package com.imstargg.infrastructure.db.core.statistics.repository

data class PlayerBrawlerResultProjection(
    val brawlerBrawlStarsId: Long,
    val result: String,
    val count: Long,
)
