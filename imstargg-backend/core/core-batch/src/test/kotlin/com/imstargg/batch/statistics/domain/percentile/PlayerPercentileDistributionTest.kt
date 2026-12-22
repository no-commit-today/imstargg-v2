package com.imstargg.batch.statistics.domain.percentile

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.within
import org.junit.jupiter.api.Test
import kotlin.random.Random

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

    @Test
    fun `그대로 센 분포의 표본의 계정 수는 분모와 같다`() {
        // when
        val sut = PlayerPercentileDistribution(sortedMapOf(10 to 2L, 11 to 3L))

        // then
        assertThat(sut.sampleCount).isEqualTo(5)
    }

    @Test
    fun `가중한 수는 높은 값부터 누적한 합을 반올림한다`() {
        // when
        val actual = PlayerPercentileDistribution.ofWeighted(weightedCounts = doubleArrayOf(1.5, 1.5, 0.0, 1.5), sampleCount = 3)

        // then
        // 누적 1.5 → 2, 3.0 → 3, 4.5 → 5
        assertThat(actual.countsByValue).isEqualTo(mapOf(0 to 2L, 1 to 1L, 3 to 2L))
        assertThat(actual.denominator).isEqualTo(5)
        assertThat(actual.sampleCount).isEqualTo(3)
    }

    @Test
    fun `가중한 분포의 같거나 높은 수는 어느 값에서도 반 명 넘게 어긋나지 않는다`() {
        // given
        val random = Random(20261222)
        val weights = doubleArrayOf(1.0, 4.55, 7.21, 162.99)
        val weighted = DoubleArray(5_000) { if (random.nextInt(4) == 0) 0.0 else weights[random.nextInt(4)] * random.nextInt(1, 4) }

        // when
        val actual = PlayerPercentileDistribution.ofWeighted(weightedCounts = weighted, sampleCount = 1)

        // then
        var exact = 0.0
        for (value in weighted.indices.reversed()) {
            exact += weighted[value]
            assertThat(actual.atOrAboveCount(value).toDouble()).isCloseTo(exact, within(0.500001))
            if (weighted[value] > 0.0) assertThat(actual.countsByValue[value]).isGreaterThanOrEqualTo(1L)
        }
    }
}
