package com.imstargg.admin.brawlstars.controller.request

import com.imstargg.core.enums.GearRarity
import com.imstargg.core.enums.Language

data class GearRegisterRequest(
    val brawlStarsId: Long,
    val rarity: GearRarity,
    val messages: Map<Language, String> = emptyMap(),
)
