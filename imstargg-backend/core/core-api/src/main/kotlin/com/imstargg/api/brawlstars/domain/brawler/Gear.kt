package com.imstargg.api.brawlstars.domain.brawler

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.Messages
import com.imstargg.core.enums.GearRarity

data class Gear(
    val id: BrawlStarsId,
    val rarity: GearRarity,
    val name: Messages,
    val imageUrl: String?,
)
