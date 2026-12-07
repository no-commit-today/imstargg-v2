package com.imstargg.api.brawlstars.domain.battle

import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.core.enums.RankedRank

data class BattlePlayer(
    val tag: BrawlStarsTag,
    val name: String,
    val rankedRank: RankedRank?,
    val brawler: BattlePlayerBrawler,
)
