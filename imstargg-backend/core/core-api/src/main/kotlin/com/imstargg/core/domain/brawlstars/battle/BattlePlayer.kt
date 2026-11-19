package com.imstargg.core.domain.brawlstars.battle

import com.imstargg.core.domain.brawlstars.BrawlStarsTag
import com.imstargg.core.enums.RankedRank

data class BattlePlayer(
    val tag: BrawlStarsTag,
    val name: String,
    val rankedRank: RankedRank?,
    val brawler: BattlePlayerBrawler,
)
