package com.imstargg.admin.brawlstars.controller.response

import com.imstargg.core.enums.Language
import java.time.Instant

data class BattleEventResponse(
    val brawlStarsId: Long,
    val modeBrawlStarsName: String?,
    val mapName: String?,
    val mapNames: Map<Language, String>,
    val mapImageUrl: String?,
    val createdAt: Instant?,
)
