package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BrawlerItemOwnershipRateTest {
    @Test
    fun `보유율은 보유 수를 전체 수로 나눈 값이다`() {
        val sut = BrawlerItemOwnershipRate(itemId = BrawlStarsId(1L), ownerCount = 1L, totalCount = 4L)

        assertThat(sut.ownershipRate).isEqualTo(0.25)
    }

    @Test
    fun `전체 수가 0 이면 보유율은 0 이다`() {
        val sut = BrawlerItemOwnershipRate(itemId = BrawlStarsId(1L), ownerCount = 0L, totalCount = 0L)

        assertThat(sut.ownershipRate).isEqualTo(0.0)
    }
}
