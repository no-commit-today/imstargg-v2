package com.imstargg.admin.brawlstars.application

import com.imstargg.core.enums.Language
import java.time.Instant

data class BattleEvent(
    val brawlStarsId: Long,
    val modeBrawlStarsName: String?,
    val mapName: String?,
    val mapNames: Map<Language, String>,
    val mapImageUrl: String?,
    val createdAt: Instant?,
)
