package com.imstargg.api.statistics.domain.player

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.statistics.domain.ResultCount
import com.imstargg.core.enums.BattleType
import java.time.LocalDate

data class PlayerBrawlerStatsItem(
    val brawlerId: BrawlStarsId,
    val resultCount: ResultCount,
)

data class PlayerBrawlerStats(
    val playerTag: BrawlStarsTag,
    val battleType: BattleType,
    val startBattleDate: LocalDate,
    val endBattleDate: LocalDate,
    val items: List<PlayerBrawlerStatsItem>,
)
