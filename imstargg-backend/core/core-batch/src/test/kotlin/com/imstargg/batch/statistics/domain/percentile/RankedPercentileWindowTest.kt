package com.imstargg.batch.statistics.domain.percentile

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource

class RankedPercentileWindowTest {
    private val sut = RankedPercentileWindow

    @ParameterizedTest
    @CsvSource("0, 1", "4, 1", "5, 2", "12, 3", "24, 6", "48, 12", "96, 24", "1000, 24")
    fun `시즌 나이를 4 로 나눠 올림하고 1 에서 24 사이로 둔다`(
        seasonAgeHours: Long,
        expectedHours: Int,
    ) {
        // when
        val hours = sut.hours(seasonAgeHours = seasonAgeHours, divisor = 4, capHours = 24)

        // then
        assertThat(hours).isEqualTo(expectedHours)
    }

    @Test
    fun `처음 보인 때를 모르면 상한이다`() {
        // when
        val hours = sut.hours(seasonAgeHours = null, divisor = 4, capHours = 24)

        // then
        assertThat(hours).isEqualTo(24)
    }
}
