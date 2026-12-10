package com.imstargg.api.statistics.domain

import com.imstargg.core.enums.BuffyType
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BrawlerBuffyOwnershipRateTest {
    @Test
    fun `보유율은 보유 수를 전체 수로 나눈 값이다`() {
        val sut = BrawlerBuffyOwnershipRate(buffyType = BuffyType.entries.first(), ownerCount = 3L, totalCount = 4L)

        assertThat(sut.ownershipRate).isEqualTo(0.75)
    }

    @Test
    fun `전체 수가 0 이면 보유율은 0 이다`() {
        val sut = BrawlerBuffyOwnershipRate(buffyType = BuffyType.entries.first(), ownerCount = 0L, totalCount = 0L)

        assertThat(sut.ownershipRate).isEqualTo(0.0)
    }
}
