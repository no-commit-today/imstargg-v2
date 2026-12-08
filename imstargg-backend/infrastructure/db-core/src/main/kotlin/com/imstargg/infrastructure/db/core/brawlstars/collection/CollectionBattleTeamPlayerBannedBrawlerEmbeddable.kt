package com.imstargg.infrastructure.db.core.brawlstars.collection

import jakarta.persistence.Column
import jakarta.persistence.Embeddable

@Embeddable
data class CollectionBattleTeamPlayerBannedBrawlerEmbeddable(
    @Column(name = "banned_brawler_brawlstars_id", updatable = false)
    val brawlStarsId: Long,
    @Column(name = "banned_brawler_name", length = 65, updatable = false)
    val name: String,
)
