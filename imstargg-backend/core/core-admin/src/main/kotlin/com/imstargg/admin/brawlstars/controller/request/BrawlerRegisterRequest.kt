package com.imstargg.admin.brawlstars.controller.request

import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.Language

data class BrawlerRegisterRequest(
    val brawlStarsId: Long,
    val rarity: BrawlerRarity,
    val role: BrawlerRole,
    val messages: Map<Language, String> = emptyMap(),
    val gearBrawlStarsIds: Set<Long> = emptySet(),
)
