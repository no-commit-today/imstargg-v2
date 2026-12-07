package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.player.Player
import com.imstargg.core.enums.FameTier
import com.imstargg.core.enums.RankedRank

data class PlayerResponse(
    val tag: String,
    val name: String,
    val nameColor: String?,
    val iconId: Long,
    val iconImageUrl: String?,
    val trophies: Int,
    val highestTrophies: Int,
    val expLevel: Int,
    val expPoints: Int,
    val qualifiedFromChampionshipChallenge: Boolean,
    val victories3vs3: Int,
    val victoriesSolo: Int,
    val victoriesDuo: Int,
    val bestRoboRumbleTime: Int,
    val bestTimeAsBigBrawler: Int,
    val totalPrestigeLevel: Int,
    val fame: Int,
    val fameTierName: String,
    val fameTier: FameTier?,
    val fameTierLevel: Int?,
    val fameTierImageUrl: String?,
    val rankedSeasonId: Int,
    val rankedRank: RankedRank?,
    val rankedElo: Int,
    val highestSeasonRankedRank: RankedRank?,
    val highestSeasonRankedElo: Int,
    val highestAllTimeRankedRank: RankedRank?,
    val highestAllTimeRankedElo: Int,
    val club: PlayerClubResponse?,
) {
    companion object {
        fun of(player: Player) =
            PlayerResponse(
                tag = player.tag.value,
                name = player.name,
                nameColor = player.nameColor,
                iconId = player.iconId.value,
                iconImageUrl = player.iconImageUrl,
                trophies = player.trophies,
                highestTrophies = player.highestTrophies,
                expLevel = player.expLevel,
                expPoints = player.expPoints,
                qualifiedFromChampionshipChallenge = player.qualifiedFromChampionshipChallenge,
                victories3vs3 = player.victories3vs3,
                victoriesSolo = player.victoriesSolo,
                victoriesDuo = player.victoriesDuo,
                bestRoboRumbleTime = player.bestRoboRumbleTime,
                bestTimeAsBigBrawler = player.bestTimeAsBigBrawler,
                totalPrestigeLevel = player.totalPrestigeLevel,
                fame = player.fame,
                fameTierName = player.fameTierName,
                fameTier = player.fameTier,
                fameTierLevel = player.fameTierLevel,
                fameTierImageUrl = player.fameTierImageUrl,
                rankedSeasonId = player.rankedSeasonId,
                rankedRank = player.rankedRank,
                rankedElo = player.rankedElo,
                highestSeasonRankedRank = player.highestSeasonRankedRank,
                highestSeasonRankedElo = player.highestSeasonRankedElo,
                highestAllTimeRankedRank = player.highestAllTimeRankedRank,
                highestAllTimeRankedElo = player.highestAllTimeRankedElo,
                club = player.club?.let { PlayerClubResponse.of(it) },
            )
    }
}
