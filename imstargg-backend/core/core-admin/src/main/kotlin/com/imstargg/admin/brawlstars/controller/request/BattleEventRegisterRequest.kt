package com.imstargg.admin.brawlstars.controller.request

import com.imstargg.core.enums.Language

data class BattleEventRegisterRequest(
    val brawlStarsId: Long,
    val modeBrawlStarsId: Long?,
    val mapName: String?,
    val mapNames: Map<Language, String> = emptyMap(),
)
