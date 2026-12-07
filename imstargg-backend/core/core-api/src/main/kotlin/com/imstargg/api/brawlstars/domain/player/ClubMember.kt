package com.imstargg.api.brawlstars.domain.player

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.core.enums.ClubMemberRole

data class ClubMember(
    val tag: BrawlStarsTag,
    val name: String,
    val nameColor: String?,
    val role: ClubMemberRole?,
    val trophies: Int,
    val iconId: BrawlStarsId,
    val iconImageUrl: String?,
)
