package com.imstargg.infrastructure.db.core.test.fixture

import com.imstargg.core.enums.PlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerClubEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerRankedRankEmbeddable

class PlayerEntityFixture {
    private var brawlStarsTag: String = "#TEST12345"
    private var name: String = "테스트플레이어"
    private var nameColor: String? = "0xffffffff"
    private var iconBrawlStarsId: Long = 28000000L
    private var trophies: Int = 10000
    private var highestTrophies: Int = 15000
    private var expLevel: Int = 100
    private var expPoints: Int = 50000
    private var qualifiedFromChampionshipChallenge: Boolean = false
    private var victories3vs3: Int = 1000
    private var victoriesSolo: Int = 500
    private var victoriesDuo: Int = 300
    private var bestRoboRumbleTime: Int = 0
    private var bestTimeAsBigBrawler: Int = 0
    private var totalPrestigeLevel: Int = 0
    private var fame: Int = 0
    private var fameTierName: String = ""
    private var rankedSeasonId: Int = 0
    private var rankedRank: PlayerRankedRankEmbeddable = PlayerRankedRankEmbeddable()
    private var rankedElo: Int = 0
    private var highestSeasonRankedRank: PlayerRankedRankEmbeddable = PlayerRankedRankEmbeddable()
    private var highestSeasonRankedElo: Int = 0
    private var highestAllTimeRankedRank: PlayerRankedRankEmbeddable = PlayerRankedRankEmbeddable()
    private var highestAllTimeRankedElo: Int = 0
    private var club: PlayerClubEmbeddable? = defaultPlayerClubEmbeddable()
    private var status: PlayerStatus = PlayerStatus.ACTIVE

    companion object {
        fun aPlayerEntity() = PlayerEntityFixture()

        fun defaultPlayerClubEmbeddable() =
            PlayerClubEmbeddable(
                brawlStarsTag = "#CLUB12345",
                name = "테스트클럽",
            )
    }

    fun withBrawlStarsTag(value: String) = apply { brawlStarsTag = value }

    fun withName(value: String) = apply { name = value }

    fun withNameColor(value: String?) = apply { nameColor = value }

    fun withIconBrawlStarsId(value: Long) = apply { iconBrawlStarsId = value }

    fun withTrophies(value: Int) = apply { trophies = value }

    fun withHighestTrophies(value: Int) = apply { highestTrophies = value }

    fun withExpLevel(value: Int) = apply { expLevel = value }

    fun withExpPoints(value: Int) = apply { expPoints = value }

    fun withQualifiedFromChampionshipChallenge(value: Boolean) = apply { qualifiedFromChampionshipChallenge = value }

    fun withVictories3vs3(value: Int) = apply { victories3vs3 = value }

    fun withVictoriesSolo(value: Int) = apply { victoriesSolo = value }

    fun withVictoriesDuo(value: Int) = apply { victoriesDuo = value }

    fun withBestRoboRumbleTime(value: Int) = apply { bestRoboRumbleTime = value }

    fun withBestTimeAsBigBrawler(value: Int) = apply { bestTimeAsBigBrawler = value }

    fun withTotalPrestigeLevel(value: Int) = apply { totalPrestigeLevel = value }

    fun withFame(value: Int) = apply { fame = value }

    fun withFameTierName(value: String) = apply { fameTierName = value }

    fun withRankedSeasonId(value: Int) = apply { rankedSeasonId = value }

    fun withRankedRank(value: PlayerRankedRankEmbeddable) = apply { rankedRank = value }

    fun withRankedElo(value: Int) = apply { rankedElo = value }

    fun withHighestSeasonRankedRank(value: PlayerRankedRankEmbeddable) = apply { highestSeasonRankedRank = value }

    fun withHighestSeasonRankedElo(value: Int) = apply { highestSeasonRankedElo = value }

    fun withHighestAllTimeRankedRank(value: PlayerRankedRankEmbeddable) = apply { highestAllTimeRankedRank = value }

    fun withHighestAllTimeRankedElo(value: Int) = apply { highestAllTimeRankedElo = value }

    fun withClub(value: PlayerClubEmbeddable?) = apply { club = value }

    fun withStatus(value: PlayerStatus) = apply { status = value }

    fun build(): PlayerEntity {
        val entity =
            PlayerEntity(
                brawlStarsTag = brawlStarsTag,
                name = name,
                nameColor = nameColor,
                iconBrawlStarsId = iconBrawlStarsId,
                trophies = trophies,
                highestTrophies = highestTrophies,
                expLevel = expLevel,
                expPoints = expPoints,
                qualifiedFromChampionshipChallenge = qualifiedFromChampionshipChallenge,
                victories3vs3 = victories3vs3,
                victoriesSolo = victoriesSolo,
                victoriesDuo = victoriesDuo,
                bestRoboRumbleTime = bestRoboRumbleTime,
                bestTimeAsBigBrawler = bestTimeAsBigBrawler,
                totalPrestigeLevel = totalPrestigeLevel,
                fame = fame,
                fameTierName = fameTierName,
                rankedSeasonId = rankedSeasonId,
                rankedRank = rankedRank,
                rankedElo = rankedElo,
                highestSeasonRankedRank = highestSeasonRankedRank,
                highestSeasonRankedElo = highestSeasonRankedElo,
                highestAllTimeRankedRank = highestAllTimeRankedRank,
                highestAllTimeRankedElo = highestAllTimeRankedElo,
                club = club,
            )
        if (status == PlayerStatus.DELETED) {
            entity.markDeleted()
        }
        return entity
    }
}
