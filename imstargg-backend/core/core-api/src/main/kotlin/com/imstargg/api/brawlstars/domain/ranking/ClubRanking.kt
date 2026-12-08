package com.imstargg.api.brawlstars.domain.ranking

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.core.enums.Country

data class ClubRanking(
    val country: Country,
    val tag: BrawlStarsTag,
    val name: String,
    val badgeId: BrawlStarsId,
    val badgeImageUrl: String?,
    val trophies: Int,
    val rank: Int,
    val memberCount: Int,
    val rankChange: Int?,
)
