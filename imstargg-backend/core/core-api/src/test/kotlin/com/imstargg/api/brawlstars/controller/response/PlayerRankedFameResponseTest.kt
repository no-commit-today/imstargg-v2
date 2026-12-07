package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.brawlstars.domain.player.Player
import com.imstargg.core.enums.FameTier
import com.imstargg.core.enums.RankedRank
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class PlayerRankedFameResponseTest {
    @Test
    fun `명성과 경쟁전 값을 그대로 옮긴다`() {
        val response =
            PlayerResponse.of(
                player(
                    fameTier = FameTier.SOLAR,
                    fameTierLevel = 2,
                    fameTierImageUrl = "https://cdn.test/player/icon/28000402.png",
                    rankedRank = RankedRank.MASTERS_2,
                    highestSeasonRankedRank = RankedRank.MASTERS_3,
                    highestAllTimeRankedRank = RankedRank.PRO,
                ),
            )

        assertThat(response.fame).isEqualTo(66242)
        assertThat(response.fameTierName).isEqualTo("SOLAR FAME II")
        assertThat(response.fameTier).isEqualTo(FameTier.SOLAR)
        assertThat(response.fameTierLevel).isEqualTo(2)
        assertThat(response.fameTierImageUrl).isEqualTo("https://cdn.test/player/icon/28000402.png")
        assertThat(response.rankedSeasonId).isEqualTo(51)
        assertThat(response.rankedRank).isEqualTo(RankedRank.MASTERS_2)
        assertThat(response.rankedElo).isEqualTo(9250)
        assertThat(response.highestSeasonRankedRank).isEqualTo(RankedRank.MASTERS_3)
        assertThat(response.highestSeasonRankedElo).isEqualTo(9512)
        assertThat(response.highestAllTimeRankedRank).isEqualTo(RankedRank.PRO)
        assertThat(response.highestAllTimeRankedElo).isEqualTo(11979)
    }

    @Test
    fun `null 인 등급과 랭크는 null 로 옮긴다`() {
        val response =
            PlayerResponse.of(
                player(
                    fameTier = null,
                    fameTierLevel = null,
                    fameTierImageUrl = null,
                    rankedRank = null,
                    highestSeasonRankedRank = null,
                    highestAllTimeRankedRank = null,
                ),
            )

        assertThat(response.fameTier).isNull()
        assertThat(response.fameTierLevel).isNull()
        assertThat(response.fameTierImageUrl).isNull()
        assertThat(response.rankedRank).isNull()
        assertThat(response.highestSeasonRankedRank).isNull()
        assertThat(response.highestAllTimeRankedRank).isNull()
        assertThat(response.fameTierName).isEqualTo("SOLAR FAME II")
    }

    private fun player(
        fameTier: FameTier?,
        fameTierLevel: Int?,
        fameTierImageUrl: String?,
        rankedRank: RankedRank?,
        highestSeasonRankedRank: RankedRank?,
        highestAllTimeRankedRank: RankedRank?,
    ) = Player(
        tag = BrawlStarsTag("#AAA1"),
        name = "alpha1",
        nameColor = null,
        iconId = BrawlStarsId(28000001L),
        iconImageUrl = null,
        trophies = 0,
        highestTrophies = 0,
        expLevel = 0,
        expPoints = 0,
        qualifiedFromChampionshipChallenge = false,
        victories3vs3 = 0,
        victoriesSolo = 0,
        victoriesDuo = 0,
        bestRoboRumbleTime = 0,
        bestTimeAsBigBrawler = 0,
        totalPrestigeLevel = 0,
        fame = 66242,
        fameTierName = "SOLAR FAME II",
        fameTier = fameTier,
        fameTierLevel = fameTierLevel,
        fameTierImageUrl = fameTierImageUrl,
        rankedSeasonId = 51,
        rankedRank = rankedRank,
        rankedElo = 9250,
        highestSeasonRankedRank = highestSeasonRankedRank,
        highestSeasonRankedElo = 9512,
        highestAllTimeRankedRank = highestAllTimeRankedRank,
        highestAllTimeRankedElo = 11979,
        club = null,
    )
}
