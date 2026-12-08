package com.imstargg.api.brawlstars.domain.player

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.core.enums.ClubType

data class Club(
    val tag: BrawlStarsTag,
    val name: String,
    val description: String,
    val type: ClubType?,
    val badgeId: BrawlStarsId,
    val badgeImageUrl: String?,
    val requiredTrophies: Int,
    val trophies: Int,
    val members: List<ClubMember>,
)
