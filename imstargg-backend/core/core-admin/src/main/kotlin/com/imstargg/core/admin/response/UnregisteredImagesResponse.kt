package com.imstargg.core.admin.response

import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType

data class UnregisteredImagesResponse(
    val type: BrawlStarsImageType,
    val targetCount: Int,
    val registeredCount: Int,
    val unregisteredBrawlStarsIds: List<Long>,
)
