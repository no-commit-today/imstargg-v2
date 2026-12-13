package com.imstargg.api.statistics.controller.response

import com.imstargg.api.statistics.domain.percentile.PlayerPercentiles

data class PlayerPercentileResponse(
    val trophy: String?,
    val ranked: String?,
    val brawlers: List<PlayerBrawlerPercentileResponse>, // 값이 있는 브롤러만, 브롤러 ID 오름차순
) {
    companion object {
        val EMPTY = PlayerPercentileResponse(trophy = null, ranked = null, brawlers = emptyList())

        fun of(percentiles: PlayerPercentiles): PlayerPercentileResponse =
            PlayerPercentileResponse(
                trophy = percentiles.trophy?.toPlainString(),
                ranked = percentiles.ranked?.toPlainString(),
                brawlers =
                    percentiles.brawlerTrophies
                        .toSortedMap()
                        .map { (brawlerId, trophy) ->
                            PlayerBrawlerPercentileResponse(brawlerId = brawlerId, trophy = trophy.toPlainString())
                        },
            )
    }
}
