package com.imstargg.infrastructure.db.core.brawlstars.player

import jakarta.persistence.Column
import jakarta.persistence.Embeddable

@Embeddable
data class PlayerBrawlerSkinEmbeddable(
    @Column(name = "skin_brawlstars_id", nullable = false)
    val brawlStarsId: Long = 0,
    @Column(name = "skin_name", length = 105, nullable = false)
    val name: String = "",
)
