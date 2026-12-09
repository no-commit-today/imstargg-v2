package com.imstargg.infrastructure.db.core.brawlstars.collection

import jakarta.persistence.Column
import jakarta.persistence.Embeddable
import jakarta.persistence.Embedded

@Embeddable
data class CollectionBattleTeamPlayerStatsEmbeddable(
    @Column(name = "stats_kills", updatable = false)
    val kills: Int,
    @Column(name = "stats_deaths", updatable = false)
    val deaths: Int,
    @Column(name = "stats_damage_dealt", updatable = false)
    val damageDealt: Int,
    @Column(name = "stats_healing", updatable = false)
    val healing: Int,
    @Column(name = "stats_damage_taken", updatable = false)
    val damageTaken: Int,
    @Embedded
    val modeStat: CollectionBattleTeamPlayerModeStatEmbeddable? = null,
)
