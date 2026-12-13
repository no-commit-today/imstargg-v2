package com.imstargg.worker.brawlstars.schedule.collection

import com.imstargg.worker.brawlstars.application.collection.CollectionFullBattleAccumulationService
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThatCode
import org.junit.jupiter.api.Test

class CollectionFullBattleAccumulationSchedulerTest {
    private val service = mockk<CollectionFullBattleAccumulationService>(relaxUnitFun = true)
    private val sut = CollectionFullBattleAccumulationScheduler(service)

    @Test
    fun `틱마다 서비스의 accumulate 를 부른다`() {
        // when
        sut.accumulate()
        sut.accumulate()
        sut.logSummary()

        // then
        verify(exactly = 2) { service.accumulate() }
        verify(exactly = 1) { service.logSummary() }
    }

    @Test
    fun `서비스가 던져도 스케줄 밖으로 새지 않는다`() {
        // given
        every { service.accumulate() } throws RuntimeException("rejected")
        every { service.logSummary() } throws RuntimeException("boom")

        // when & then
        assertThatCode { sut.accumulate() }.doesNotThrowAnyException()
        assertThatCode { sut.logSummary() }.doesNotThrowAnyException()
    }
}
