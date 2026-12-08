package com.imstargg.admin.brawlstars.application

import com.imstargg.core.enums.Language

data class BattleEventMode(
    val brawlStarsId: Long,
    val brawlStarsName: String,
    val names: Map<Language, String>,
    val iconImageUrl: String?,
)
