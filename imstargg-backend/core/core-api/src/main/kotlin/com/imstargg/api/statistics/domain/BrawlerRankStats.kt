package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId

data class BrawlerRankStatsItem(
    val brawlerId: BrawlStarsId,
    val totalBattleCount: Long,
    val averageRank: Double,
)

data class BrawlerRankStats(
    val items: List<BrawlerRankStatsItem>,
) {
    companion object {
        /** 브롤러마다 한 줄씩 받는다(패치·티어 구간·이벤트·브롤러가 통계 행의 키다). */
        fun create(counts: List<BrawlerRankCount>): BrawlerRankStats = BrawlerRankStats(items = counts.map { it.toStatsItem() })
    }
}
