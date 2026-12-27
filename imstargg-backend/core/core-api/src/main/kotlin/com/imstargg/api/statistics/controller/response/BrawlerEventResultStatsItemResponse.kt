package com.imstargg.api.statistics.controller.response

import com.imstargg.api.statistics.domain.BrawlerEventResultStatsItem

data class BrawlerEventResultStatsItemResponse(
    val eventId: Long,
    val battleCount: Long,
    val winRate: Double,
) {
    companion object {
        fun of(item: BrawlerEventResultStatsItem) =
            BrawlerEventResultStatsItemResponse(
                eventId = item.eventId.value,
                battleCount = item.battleCount,
                winRate = item.winRate,
            )
    }
}
