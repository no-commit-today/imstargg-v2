package com.imstargg.core.domain.brawlstars.player

import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.core.domain.brawlstars.BrawlStarsTag
import com.imstargg.core.enums.FameTier
import com.imstargg.core.enums.RankedRank

data class Player(
    val tag: BrawlStarsTag,
    val name: String,
    val nameColor: String?,
    val iconId: BrawlStarsId,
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
    val club: PlayerClub?,
)
