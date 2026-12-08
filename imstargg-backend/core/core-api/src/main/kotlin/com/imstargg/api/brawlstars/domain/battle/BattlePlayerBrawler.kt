package com.imstargg.api.brawlstars.domain.battle

import com.imstargg.api.brawlstars.domain.brawler.Brawler

data class BattlePlayerBrawler(
    val brawler: Brawler?,
    val power: Int,
    val trophies: Int?,
    val trophyChange: Int?,
)
