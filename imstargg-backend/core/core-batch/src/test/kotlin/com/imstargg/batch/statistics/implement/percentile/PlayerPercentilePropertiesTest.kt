package com.imstargg.batch.statistics.implement.percentile

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import java.time.Duration

class PlayerPercentilePropertiesTest {
    @Test
    fun `기본값은 설계가 고정한 값이다`() {
        // when
        val sut = PlayerPercentileProperties()

        // then
        assertThat(sut.syncMargin).isEqualTo(Duration.ofMinutes(10))
        assertThat(sut.trophyWindowDays).isEqualTo(7)
        assertThat(sut.rankedWindowDivisor).isEqualTo(4)
        assertThat(sut.rankedWindowCapHours).isEqualTo(24)
    }

    @Test
    fun `트로피 창이 7일을 넘으면 거절한다`() {
        // when, then
        assertThatThrownBy { PlayerPercentileProperties(trophyWindowDays = 8) }
            .isInstanceOf(IllegalArgumentException::class.java)
            .hasMessageContaining("trophyWindowDays")
    }
}
