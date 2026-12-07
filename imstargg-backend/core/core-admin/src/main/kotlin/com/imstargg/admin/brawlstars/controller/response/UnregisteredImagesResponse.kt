package com.imstargg.admin.brawlstars.controller.response

import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType

data class UnregisteredImagesResponse(
    val type: BrawlStarsImageType,
    val targetCount: Int,
    val registeredCount: Int,
    val unregisteredBrawlStarsIds: List<Long>,
)
