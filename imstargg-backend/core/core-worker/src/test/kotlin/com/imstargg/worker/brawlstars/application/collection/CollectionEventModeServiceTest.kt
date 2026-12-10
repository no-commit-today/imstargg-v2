package com.imstargg.worker.brawlstars.application.collection

import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionEventModeJpaRepository
import com.imstargg.worker.brawlstars.implement.collection.CollectionEventModeSnapshot
import io.mockk.every
import io.mockk.mockk
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class CollectionEventModeServiceTest {
    @Test
    fun `다시 읽으면 DB 의 바뀐 수집 유형을 반영한다`() {
        // given
        val repository = mockk<CollectionEventModeJpaRepository>()
        every { repository.findAll() } returns
            listOf(CollectionEventModeEntity(20L, CollectionEventModeType.RESULT_3VS3)) andThen
            listOf(
                CollectionEventModeEntity(20L, CollectionEventModeType.RESULT_3VS3),
                CollectionEventModeEntity(6L, CollectionEventModeType.SOLO_SHOWDOWN),
            )
        val snapshot = CollectionEventModeSnapshot(repository)
        snapshot.reload()
        val sut = CollectionEventModeService(snapshot)

        // when
        sut.reload()

        // then
        assertThat(snapshot.find(6L)).isEqualTo(CollectionEventModeType.SOLO_SHOWDOWN)
    }
}
