package com.imstargg.api.brawlstars.domain.brawler

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.Messages
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole

data class Brawler(
    val id: BrawlStarsId,
    val name: Messages,
    val rarity: BrawlerRarity,
    val role: BrawlerRole,
    val portraitImageUrl: String?,
    val pinImageUrl: String?,
)
