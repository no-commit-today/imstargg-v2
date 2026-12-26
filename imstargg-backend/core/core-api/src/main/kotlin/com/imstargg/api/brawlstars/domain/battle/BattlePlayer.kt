package com.imstargg.api.brawlstars.domain.battle

import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.brawlstars.domain.brawler.Brawler
import com.imstargg.core.enums.RankedRank

data class BattlePlayer(
    val tag: BrawlStarsTag,
    val name: String,
    val rankedRank: RankedRank?,
    val brawler: BattlePlayerBrawler,
    val stats: BattlePlayerStats?,
    /** 이 팀원이 밴한 브롤러. 밴이 없거나 등록되지 않은 브롤러면 null 이다. */
    val bannedBrawler: Brawler?,
)
