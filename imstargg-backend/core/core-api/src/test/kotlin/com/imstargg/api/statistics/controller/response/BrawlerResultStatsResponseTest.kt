package com.imstargg.api.statistics.controller.response

import com.fasterxml.jackson.databind.ObjectMapper
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.brawler.Brawlers
import com.imstargg.api.statistics.domain.BrawlerResultStats
import com.imstargg.api.statistics.domain.BrawlerResultStatsItem
import com.imstargg.api.statistics.domain.BrawlerTierScore
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BrawlerResultStatsResponseTest {
    @Test
    fun `티어가 없으면 tier 는 null 이고 tierScore 는 값이 있다`() {
        // given
        val stats =
            BrawlerResultStats(
                totalBattleCount = 10,
                items =
                    listOf(
                        BrawlerResultStatsItem(
                            brawlerId = BrawlStarsId(1L),
                            battleCount = 100,
                            pickRate = 0.1,
                            winRate = 0.9,
                            starPlayerRate = 0.0,
                            tierScore = BrawlerTierScore(value = 66, tier = null),
                        ),
                    ),
            )

        // when
        val sut = BrawlerResultStatsResponse.of(stats, Brawlers(emptyList()))
        val json = ObjectMapper().readTree(ObjectMapper().writeValueAsString(sut))
        val item = json.get("items").get(0)

        // then
        assertThat(item.has("tier")).isTrue()
        assertThat(item.get("tier").isNull).isTrue()
        assertThat(item.get("tierScore").asInt()).isEqualTo(66)
    }
}
