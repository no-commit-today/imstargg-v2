package com.imstargg.api.brawlstars.domain.brawler

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.Messages

data class HyperCharge(
    val id: BrawlStarsId,
    val name: Messages,
    val imageUrl: String?,
    val buffyStateImageUrl: String? = null,
)
