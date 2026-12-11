package com.imstargg.infrastructure.db.core.brawlstars.collection

import jakarta.persistence.Column
import jakarta.persistence.Embeddable

@Embeddable
data class CollectionPlayerSnapshotProfileEmbeddable(
    @Column(name = "name", length = 105)
    val name: String? = null,
    @Column(name = "name_color", length = 45)
    val nameColor: String? = null,
    @Column(name = "icon_brawlstars_id")
    val iconBrawlStarsId: Long? = null,
    @Column(name = "trophies")
    val trophies: Int? = null,
    @Column(name = "highest_trophies")
    val highestTrophies: Int? = null,
    @Column(name = "exp_level")
    val expLevel: Int? = null,
    @Column(name = "exp_points")
    val expPoints: Int? = null,
    @Column(name = "qualified_from_championship_challenge")
    val qualifiedFromChampionshipChallenge: Boolean? = null,
    @Column(name = "victories_3vs3")
    val victories3vs3: Int? = null,
    @Column(name = "victories_solo")
    val victoriesSolo: Int? = null,
    @Column(name = "victories_duo")
    val victoriesDuo: Int? = null,
    @Column(name = "best_robo_rumble_time")
    val bestRoboRumbleTime: Int? = null,
    @Column(name = "best_time_as_big_brawler")
    val bestTimeAsBigBrawler: Int? = null,
    @Column(name = "total_prestige_level")
    val totalPrestigeLevel: Int? = null,
    @Column(name = "fame")
    val fame: Int? = null,
    @Column(name = "fame_tier_name", length = 45)
    val fameTierName: String? = null,
    @Column(name = "ranked_season_id")
    val rankedSeasonId: Int? = null,
    @Column(name = "ranked_rank")
    val rankedRank: Int? = null,
    @Column(name = "ranked_rank_name", length = 45)
    val rankedRankName: String? = null,
    @Column(name = "ranked_elo")
    val rankedElo: Int? = null,
    @Column(name = "highest_season_ranked_rank")
    val highestSeasonRankedRank: Int? = null,
    @Column(name = "highest_season_ranked_rank_name", length = 45)
    val highestSeasonRankedRankName: String? = null,
    @Column(name = "highest_season_ranked_elo")
    val highestSeasonRankedElo: Int? = null,
    @Column(name = "highest_all_time_ranked_rank")
    val highestAllTimeRankedRank: Int? = null,
    @Column(name = "highest_all_time_ranked_rank_name", length = 45)
    val highestAllTimeRankedRankName: String? = null,
    @Column(name = "highest_all_time_ranked_elo")
    val highestAllTimeRankedElo: Int? = null,
    @Column(name = "club_brawlstars_tag", length = 45)
    val clubBrawlStarsTag: String? = null,
    @Column(name = "club_name", length = 105)
    val clubName: String? = null,
)
