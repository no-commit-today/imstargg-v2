package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.ranking.ClubRanking
import com.imstargg.core.enums.Country

data class ClubRankingResponse(
    val country: Country,
    val tag: String,
    val name: String,
    val badgeId: Long,
    val badgeImageUrl: String?,
    val trophies: Int,
    val rank: Int,
    val memberCount: Int,
    val rankChange: Int?,
) {
    companion object {
        fun of(ranking: ClubRanking) =
            ClubRankingResponse(
                country = ranking.country,
                tag = ranking.tag.value,
                name = ranking.name,
                badgeId = ranking.badgeId.value,
                badgeImageUrl = ranking.badgeImageUrl,
                trophies = ranking.trophies,
                rank = ranking.rank,
                memberCount = ranking.memberCount,
                rankChange = ranking.rankChange,
            )
    }
}
