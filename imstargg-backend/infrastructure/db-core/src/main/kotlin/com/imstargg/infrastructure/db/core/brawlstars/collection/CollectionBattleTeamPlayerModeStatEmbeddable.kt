package com.imstargg.infrastructure.db.core.brawlstars.collection

import jakarta.persistence.Column
import jakarta.persistence.Embeddable

@Embeddable
data class CollectionBattleTeamPlayerModeStatEmbeddable(
    @Column(name = "stats_mode_stat_type", length = 45, updatable = false)
    val type: String,
    @Column(name = "stats_mode_stat_value", updatable = false)
    val value: Int,
)
