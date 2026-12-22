package com.imstargg.api.statistics.domain.percentile

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class PlayerPercentileDistributionTest {
    private val sut =
        PlayerPercentileDistribution(
            denominator = 1_000,
            sampleCount = 1_000,
            counts = mapOf(0 to 400L, 100 to 300L, 200 to 200L, 300 to 100L),
        )

    @Test
    fun `값이 같은 계정을 함께 센다`() {
        assertThat(sut.percentileOf(300)).isEqualByComparingTo("10.00")
    }

    @Test
    fun `분포에 없는 값은 그 값보다 높은 계정을 센다`() {
        assertThat(sut.percentileOf(250)).isEqualByComparingTo("10.00")
    }

    @Test
    fun `가운데 값`() {
        assertThat(sut.percentileOf(200)).isEqualByComparingTo("30.00")
    }

    @Test
    fun `모든 계정보다 높으면 가장 작은 값이다`() {
        assertThat(sut.percentileOf(301)).isEqualByComparingTo("0.01")
    }

    @Test
    fun `가장 낮은 값과 그 아래는 100 이다`() {
        assertThat(sut.percentileOf(0)).isEqualByComparingTo("100.00")
        assertThat(sut.percentileOf(-5)).isEqualByComparingTo("100.00")
    }

    @Test
    fun `끝의 0 이 남는다`() {
        assertThat(sut.percentileOf(200)!!.toPlainString()).isEqualTo("30.00")
    }

    @Test
    fun `표본의 계정 수가 하한 미만이면 분모가 커도 내지 않는다`() {
        val small = PlayerPercentileDistribution(denominator = 10_000_000, sampleCount = 999, counts = mapOf(10 to 10_000_000L))
        assertThat(small.percentileOf(10)).isNull()
    }

    @Test
    fun `분모는 넘겨받은 값을 쓴다 - 계정 수의 합으로 다시 세지 않는다`() {
        val given = PlayerPercentileDistribution(denominator = 2_000, sampleCount = 2_000, counts = mapOf(10 to 500L))
        assertThat(given.percentileOf(10)).isEqualByComparingTo("25.00")
    }

    @Test
    fun `값이 없는 분포도 표본의 계정 수가 하한 이상이면 가장 작은 값을 낸다`() {
        val empty = PlayerPercentileDistribution(denominator = 1_000, sampleCount = 1_000, counts = emptyMap())
        assertThat(empty.percentileOf(10)).isEqualByComparingTo("0.01")
    }
}
