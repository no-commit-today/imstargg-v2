package com.imstargg.batch.statistics.domain.percentile

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class PlayerPercentileDistributionTest {
    @Test
    fun `이웃한 값은 세지 않고 같은 값은 센다`() {
        // given
        val sut = PlayerPercentileDistribution(sortedMapOf(10 to 2L, 11 to 3L))

        // when
        val denominator = sut.denominator
        val atOrAbove10 = sut.atOrAboveCount(10)
        val atOrAbove11 = sut.atOrAboveCount(11)
        val atOrAbove12 = sut.atOrAboveCount(12)

        // then
        assertThat(denominator).isEqualTo(5)
        assertThat(atOrAbove11).isEqualTo(3)
        assertThat(atOrAbove10).isEqualTo(5)
        assertThat(atOrAbove12).isZero()
    }

    @Test
    fun `분위수는 위에서부터 그 몫에 처음 닿는 값이다`() {
        // given
        val sut = PlayerPercentileDistribution(sortedMapOf(10 to 5L, 11 to 3L, 12 to 2L))

        // when
        val top10 = sut.valueAtTopPercent(10.0)
        val top20 = sut.valueAtTopPercent(20.0)
        val top21 = sut.valueAtTopPercent(21.0)
        val top50 = sut.valueAtTopPercent(50.0)
        val top51 = sut.valueAtTopPercent(51.0)
        val top100 = sut.valueAtTopPercent(100.0)

        // then
        // 위에서부터 12 가 2명(20%), 11 까지 5명(50%), 10 까지 10명(100%)
        assertThat(top10).isEqualTo(12)
        assertThat(top20).isEqualTo(12)
        assertThat(top21).isEqualTo(11)
        assertThat(top50).isEqualTo(11)
        assertThat(top51).isEqualTo(10)
        assertThat(top100).isEqualTo(10)
    }

    @Test
    fun `분모가 0 이면 분위수가 없다`() {
        // given
        val sut = PlayerPercentileDistribution(sortedMapOf<Int, Long>())

        // when
        val median = sut.valueAtTopPercent(50.0)

        // then
        assertThat(sut.denominator).isZero()
        assertThat(sut.atOrAboveCount(0)).isZero()
        assertThat(median).isNull()
    }
}
