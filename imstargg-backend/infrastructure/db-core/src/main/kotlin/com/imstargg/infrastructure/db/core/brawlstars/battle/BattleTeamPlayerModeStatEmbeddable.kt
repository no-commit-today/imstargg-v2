package com.imstargg.infrastructure.db.core.brawlstars.battle

import jakarta.persistence.Column
import jakarta.persistence.Embeddable

@Embeddable
data class BattleTeamPlayerModeStatEmbeddable(
    @Column(name = "stats_mode_stat_type", length = 45, updatable = false)
    val type: String,
    @Column(name = "stats_mode_stat_value", updatable = false)
    val value: Int,
)
