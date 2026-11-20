package com.imstargg.infrastructure.db.core.brawlstars.battle

import jakarta.persistence.Column
import jakarta.persistence.Embeddable

@Embeddable
data class BattleTeamPlayerEntityStats(
    @Column(name = "stats_kills", updatable = false, nullable = false)
    val kills: Int = 0,
    @Column(name = "stats_deaths", updatable = false, nullable = false)
    val deaths: Int = 0,
    @Column(name = "stats_damage_dealt", updatable = false, nullable = false)
    val damageDealt: Int = 0,
    @Column(name = "stats_healing", updatable = false, nullable = false)
    val healing: Int = 0,
    @Column(name = "stats_damage_taken", updatable = false, nullable = false)
    val damageTaken: Int = 0,
    @Column(name = "stats_mode_stat_type", length = 45, updatable = false, nullable = false)
    val modeStatType: String = "",
    @Column(name = "stats_mode_stat_value", updatable = false, nullable = false)
    val modeStatValue: Int = 0,
)
