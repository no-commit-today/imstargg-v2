package com.imstargg.admin.brawlstars.application

import com.imstargg.core.enums.GearRarity
import com.imstargg.core.enums.Language

data class Gear(
    val brawlStarsId: Long,
    val names: Map<Language, String>,
    val rarity: GearRarity,
    val imageUrl: String?,
)
