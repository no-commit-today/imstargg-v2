package com.imstargg.api.statistics.controller.response

import com.imstargg.api.statistics.domain.percentile.PlayerPercentiles
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.math.BigDecimal

class PlayerPercentileResponseTest {
    @Test
    fun `끝의 0 을 채운 문자열로 옮기고 브롤러는 ID 차례다`() {
        // given
        val percentiles =
            PlayerPercentiles(
                trophy = BigDecimal("84.00"),
                ranked = BigDecimal("0.01"),
                brawlerTrophies = mapOf(16000002L to BigDecimal("100.00"), 16000000L to BigDecimal("4.52")),
            )

        // when
        val result = PlayerPercentileResponse.of(percentiles)

        // then
        assertThat(result.trophy).isEqualTo("84.00")
        assertThat(result.ranked).isEqualTo("0.01")
        assertThat(result.brawlers).containsExactly(
            PlayerBrawlerPercentileResponse(brawlerId = 16000000L, trophy = "4.52"),
            PlayerBrawlerPercentileResponse(brawlerId = 16000002L, trophy = "100.00"),
        )
    }

    @Test
    fun `값이 없으면 null 과 빈 목록이다`() {
        // when
        val result = PlayerPercentileResponse.of(PlayerPercentiles.EMPTY)

        // then
        assertThat(result).isEqualTo(PlayerPercentileResponse.EMPTY)
    }
}
