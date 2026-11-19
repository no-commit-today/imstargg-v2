package com.imstargg.client.brawlstars.response

import com.fasterxml.jackson.annotation.JsonProperty

data class PlayerResponse(
    val tag: String,
    val name: String,
    val nameColor: String?,
    val icon: PlayerIconResponse,
    val trophies: Int,
    val highestTrophies: Int,
    val expLevel: Int,
    val expPoints: Int,
    val isQualifiedFromChampionshipChallenge: Boolean,
    @field:JsonProperty("3vs3Victories")
    val victories3vs3: Int,
    @field:JsonProperty("soloVictories")
    val victoriesSolo: Int,
    @field:JsonProperty("duoVictories")
    val victoriesDuo: Int,
    val bestRoboRumbleTime: Int,
    val bestTimeAsBigBrawler: Int,
    val totalPrestigeLevel: Int,
    val club: PlayerClubResponse?,
    val brawlers: List<BrawlerStatResponse>,
    val fame: Int = 0,
    val fameTierName: String? = null,
    val rankedSeasonId: Int = 0,
    val rankedRank: Int = 0,
    val rankedRankName: String? = null,
    val rankedElo: Int = 0,
    val highestSeasonRankedRank: Int = 0,
    val highestSeasonRankedRankName: String? = null,
    val highestSeasonRankedElo: Int = 0,
    val highestAllTimeRankedRank: Int = 0,
    val highestAllTimeRankedRankName: String? = null,
    val highestAllTimeRankedElo: Int = 0,
)
