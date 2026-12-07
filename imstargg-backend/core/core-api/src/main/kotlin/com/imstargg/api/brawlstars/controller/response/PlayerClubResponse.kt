package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.player.PlayerClub

data class PlayerClubResponse(
    val tag: String,
    val name: String,
) {
    companion object {
        fun of(club: PlayerClub) =
            PlayerClubResponse(
                tag = club.tag.value,
                name = club.name,
            )
    }
}
