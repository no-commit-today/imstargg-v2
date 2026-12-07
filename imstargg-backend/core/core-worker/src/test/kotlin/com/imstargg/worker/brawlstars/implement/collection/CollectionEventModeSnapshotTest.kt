package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionEventModeJpaRepository
import io.mockk.every
import io.mockk.mockk
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows

class CollectionEventModeSnapshotTest {
    private val repository = mockk<CollectionEventModeJpaRepository>()
    private val sut = CollectionEventModeSnapshot(repository)

    private val seeded =
        listOf(
            CollectionEventModeEntity(20L, CollectionEventModeType.RESULT_3VS3),
            CollectionEventModeEntity(6L, CollectionEventModeType.SOLO_SHOWDOWN),
        )

    @Test
    fun `읽은 행으로 모드 ID 의 유형을 찾는다`() {
        // given
        every { repository.findAll() } returns seeded

        // when
        sut.reload()

        // then
        assertThat(sut.find(20L)).isEqualTo(CollectionEventModeType.RESULT_3VS3)
        assertThat(sut.find(6L)).isEqualTo(CollectionEventModeType.SOLO_SHOWDOWN)
        assertThat(sut.find(25L)).isNull()
    }

    @Test
    fun `다시 읽기에 실패하면 예외를 던지고 이전 목록을 그대로 쓴다`() {
        // given
        every { repository.findAll() } returns seeded andThenThrows RuntimeException("db down")
        sut.reload()

        // when & then
        assertThrows<RuntimeException> { sut.reload() }
        assertThat(sut.find(20L)).isEqualTo(CollectionEventModeType.RESULT_3VS3)
    }

    @Test
    fun `init 에서 읽기에 실패하면 예외가 밖으로 나간다`() {
        // given
        every { repository.findAll() } throws RuntimeException("db down")

        // when & then
        assertThrows<RuntimeException> { sut.init() }
    }

    @Test
    fun `빈 목록을 읽으면 아무 모드도 찾지 않는다`() {
        // given
        every { repository.findAll() } returns seeded andThen emptyList()
        sut.reload()

        // when
        sut.reload()

        // then
        assertThat(sut.find(20L)).isNull()
    }
}
