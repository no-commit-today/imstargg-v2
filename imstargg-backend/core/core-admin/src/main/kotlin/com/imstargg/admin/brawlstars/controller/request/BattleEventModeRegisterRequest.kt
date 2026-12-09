package com.imstargg.admin.brawlstars.controller.request

import com.imstargg.core.enums.Language

data class BattleEventModeRegisterRequest(
    val brawlStarsId: Long,
    val brawlStarsName: String,
    val messages: Map<Language, String> = emptyMap(),
)
