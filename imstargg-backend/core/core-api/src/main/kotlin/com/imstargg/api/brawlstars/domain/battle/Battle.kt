package com.imstargg.api.brawlstars.domain.battle

import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.brawlstars.domain.event.BattleEvent
import com.imstargg.core.enums.BattleMode
import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
import java.time.Instant

data class Battle(
    val battleTime: Instant,
    val event: BattleEvent?,
    val mode: BattleMode,
    val type: BattleType?,
    val result: BattleResult?,
    val duration: Int?,
    val starPlayerTag: BrawlStarsTag?,
    val rank: Int?,
    val trophyChange: Int?,
    val teams: List<List<BattlePlayer>>,
)
