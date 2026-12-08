package com.imstargg.admin.brawlstars.application

import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType

data class UnregisteredImages(
    val type: BrawlStarsImageType,
    val targetCount: Int,
    val registeredCount: Int,
    val unregisteredBrawlStarsIds: List<Long>,
)
