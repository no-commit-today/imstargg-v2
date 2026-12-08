package com.imstargg.worker.brawlstars.application.collection

import com.imstargg.worker.brawlstars.domain.Battle
import com.imstargg.worker.brawlstars.implement.collection.CollectionBattleAggregator
import io.mockk.every
import io.mockk.justRun
import io.mockk.mockk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import org.springframework.core.task.TaskRejectedException

class CollectionBattleServiceTest {
    private val collectionBattleAggregator = mockk<CollectionBattleAggregator>()
    private val sut = CollectionBattleService(collectionBattleAggregator)

    @Test
    fun `전투의 수집을 비동기 집계에 맡긴다`() {
        // given
        val battles = emptyList<Battle>()
        justRun { collectionBattleAggregator.asyncAggregate(battles) }

        // when
        sut.submit(battles)

        // then
        verify(exactly = 1) { collectionBattleAggregator.asyncAggregate(battles) }
        verify(exactly = 0) { collectionBattleAggregator.aggregate(any()) }
    }

    @Test
    fun `제출이 거절되면 예외를 그대로 올린다`() {
        // given
        every { collectionBattleAggregator.asyncAggregate(any()) } throws TaskRejectedException("큐 포화")

        // when
        val thrown = catchThrowableOfType(TaskRejectedException::class.java) { sut.submit(emptyList()) }

        // then
        assertThat(thrown).hasMessage("큐 포화")
    }
}
