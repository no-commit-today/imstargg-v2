package com.imstargg.infrastructure.db.core.brawlstars.battle

import jakarta.persistence.Column
import jakarta.persistence.Embeddable

@Embeddable
data class BattleTeamPlayerEntityBannedBrawler(
    @Column(name = "banned_brawler_brawlstars_id", updatable = false, nullable = false)
    val brawlStarsId: Long = 0,
    @Column(name = "banned_brawler_name", length = 65, updatable = false, nullable = false)
    val name: String = "",
)
