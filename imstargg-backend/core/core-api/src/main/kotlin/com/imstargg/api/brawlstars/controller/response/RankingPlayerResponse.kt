package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.ranking.RankingPlayer

data class RankingPlayerResponse(
    val tag: String,
    val name: String,
    val nameColor: String?,
    val iconId: Long,
    val iconImageUrl: String?,
    val clubName: String,
) {
    companion object {
        fun of(player: RankingPlayer) =
            RankingPlayerResponse(
                tag = player.tag.value,
                name = player.name,
                nameColor = player.nameColor,
                iconId = player.iconId.value,
                iconImageUrl = player.iconImageUrl,
                clubName = player.clubName,
            )
    }
}
