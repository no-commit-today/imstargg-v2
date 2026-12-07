package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.player.ClubMember
import com.imstargg.core.enums.ClubMemberRole

data class ClubMemberResponse(
    val tag: String,
    val name: String,
    val nameColor: String?,
    val role: ClubMemberRole?,
    val trophies: Int,
    val iconId: Long,
    val iconImageUrl: String?,
) {
    companion object {
        fun of(member: ClubMember) =
            ClubMemberResponse(
                tag = member.tag.value,
                name = member.name,
                nameColor = member.nameColor,
                role = member.role,
                trophies = member.trophies,
                iconId = member.iconId.value,
                iconImageUrl = member.iconImageUrl,
            )
    }
}
