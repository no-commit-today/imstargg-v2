package com.imstargg.worker.brawlstars.schedule.collection

import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionEventModeJpaRepository
import com.imstargg.worker.brawlstars.application.collection.CollectionEventModeService
import com.imstargg.worker.brawlstars.implement.collection.CollectionEventModeSnapshot
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class CollectionEventModeReloadSchedulerTest {
    @Test
    fun `다시 읽기에 실패해도 예외를 밖으로 내지 않고 이전 목록을 유지한다`() {
        // given
        val repository = mockk<CollectionEventModeJpaRepository>()
        every { repository.findAll() } returns
            listOf(CollectionEventModeEntity(20L, CollectionEventModeType.RESULT_3VS3)) andThenThrows
            RuntimeException("db down")
        val snapshot = CollectionEventModeSnapshot(repository)
        snapshot.reload()
        val sut = CollectionEventModeReloadScheduler(CollectionEventModeService(snapshot))

        // when
        sut.reload()

        // then
        verify(exactly = 2) { repository.findAll() }
        assertThat(snapshot.find(20L)).isEqualTo(CollectionEventModeType.RESULT_3VS3)
    }
}
