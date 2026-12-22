package com.imstargg.core.enums

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.math.BigDecimal

class PlayerPercentileTest {
    private val sut = PlayerPercentile

    @Test
    fun `반올림해 소수 둘째 자리까지 낸다`() {
        // given & when & then
        assertThat(sut.of(atOrAboveCount = 167_929, denominator = 200_000, sampleCount = 200_000)).isEqualTo(BigDecimal("83.96"))
        assertThat(sut.of(atOrAboveCount = 167_930, denominator = 200_000, sampleCount = 200_000)).isEqualTo(BigDecimal("83.97"))
    }

    @Test
    fun `가장 작은 값은 0점01 이다`() {
        // given & when
        val actual = sut.of(atOrAboveCount = 1, denominator = 3_000_000, sampleCount = 3_000_000)

        // then
        assertThat(actual).isEqualTo(BigDecimal("0.01"))
    }

    @Test
    fun `표본 최댓값보다 높은 점수도 0점01 이다`() {
        // given & when
        val actual = sut.of(atOrAboveCount = 0, denominator = 3_000, sampleCount = 3_000)

        // then
        assertThat(actual).isEqualTo(BigDecimal("0.01"))
    }

    @Test
    fun `전부면 100 이다`() {
        // given & when
        val actual = sut.of(atOrAboveCount = 2_000, denominator = 2_000, sampleCount = 2_000)

        // then
        assertThat(actual).isEqualByComparingTo(BigDecimal("100.00"))
    }

    @Test
    fun `표본이 1000 미만이면 분모가 커도 내지 않는다`() {
        // given & when & then
        assertThat(sut.of(atOrAboveCount = 100_000, denominator = 10_000_000, sampleCount = 999)).isNull()
        assertThat(sut.of(atOrAboveCount = 100_000, denominator = 10_000_000, sampleCount = 1_000)).isEqualTo(BigDecimal("1.00"))
    }

    @Test
    fun `반올림 전 값은 소수 넷째 자리다`() {
        // given & when
        val actual = sut.rawOf(167_929, 200_000)

        // then
        assertThat(actual).isEqualTo(BigDecimal("83.9645"))
    }

    @Test
    fun `반올림 전 값은 넷째 자리 아래를 버린다`() {
        // given & when & then
        assertThat(sut.rawOf(1, 3_000)).isEqualTo(BigDecimal("0.0333"))
        assertThat(sut.rawOf(2, 3_000)).isEqualTo(BigDecimal("0.0666"))
    }

    @Test
    fun `분모가 0 이면 반올림 전 값도 없다`() {
        // given & when
        val actual = sut.rawOf(0, 0)

        // then
        assertThat(actual).isNull()
    }
}
