package com.imstargg.infrastructure.db.core.brawlstars.player

import jakarta.persistence.Column
import jakarta.persistence.Embeddable

@Embeddable
data class PlayerRankedRankEmbeddable(
    @Column(nullable = false)
    val value: Int = 0,
    @Column(nullable = false, length = 45)
    val name: String = "",
)
