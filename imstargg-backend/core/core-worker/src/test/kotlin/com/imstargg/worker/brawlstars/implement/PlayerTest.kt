package com.imstargg.worker.brawlstars.implement

import com.imstargg.client.brawlstars.response.BrawlerBuffiesResponse
import com.imstargg.client.brawlstars.response.BrawlerStatResponse
import com.imstargg.client.brawlstars.response.PlayerClubResponse
import com.imstargg.client.brawlstars.response.PlayerIconResponse
import com.imstargg.client.brawlstars.response.PlayerResponse
import com.imstargg.client.brawlstars.response.SkinResponse
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerClubEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerRankedRankEmbeddable
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class PlayerTest {
    @Test
    fun `만들 때 명성·경쟁전 값을 그대로 담는다`() {
        val response =
            createResponse(
                fame = 1234,
                fameTierName = "STARR FORCE FAME I",
                rankedSeasonId = 7,
                rankedRank = 23,
                rankedRankName = "NEW RANK",
                rankedElo = 3100,
                highestSeasonRankedRank = 19,
                highestSeasonRankedRankName = "LEGENDARY III",
                highestSeasonRankedElo = 3300,
                highestAllTimeRankedRank = 22,
                highestAllTimeRankedRankName = "PRO",
                highestAllTimeRankedElo = 3900,
            )

        val entity = Player.create(response).entity

        assertThat(entity.fame).isEqualTo(1234)
        assertThat(entity.fameTierName).isEqualTo("STARR FORCE FAME I")
        assertThat(entity.rankedSeasonId).isEqualTo(7)
        assertThat(entity.rankedRank.value).isEqualTo(23)
        assertThat(entity.rankedRank.name).isEqualTo("NEW RANK")
        assertThat(entity.rankedElo).isEqualTo(3100)
        assertThat(entity.highestSeasonRankedRank.value).isEqualTo(19)
        assertThat(entity.highestSeasonRankedRank.name).isEqualTo("LEGENDARY III")
        assertThat(entity.highestSeasonRankedElo).isEqualTo(3300)
        assertThat(entity.highestAllTimeRankedRank.value).isEqualTo(22)
        assertThat(entity.highestAllTimeRankedRank.name).isEqualTo("PRO")
        assertThat(entity.highestAllTimeRankedElo).isEqualTo(3900)
    }

    @Test
    fun `새로 만든 플레이어와 갱신한 플레이어의 프로필 값이 같다`() {
        val response =
            createResponse(
                fame = 1234,
                fameTierName = "STARR FORCE FAME I",
                rankedSeasonId = 7,
                rankedRank = 23,
                rankedRankName = "NEW RANK",
                rankedElo = 3100,
                highestSeasonRankedRank = 19,
                highestSeasonRankedRankName = "LEGENDARY III",
                highestSeasonRankedElo = 3300,
                highestAllTimeRankedRank = 22,
                highestAllTimeRankedRankName = "PRO",
                highestAllTimeRankedElo = 3900,
            ).copy(
                nameColor = "0xffff0000",
                bestRoboRumbleTime = 7,
                bestTimeAsBigBrawler = 8,
                totalPrestigeLevel = 9,
                isQualifiedFromChampionshipChallenge = false,
                club = PlayerClubResponse(tag = "#CLUB", name = "Club"),
            )
        val existing =
            Player(
                entity =
                    PlayerEntity(
                        brawlStarsTag = response.tag,
                        name = "old",
                        nameColor = "0xff000000",
                        iconBrawlStarsId = 99,
                        trophies = 1,
                        highestTrophies = 2,
                        expLevel = 3,
                        expPoints = 4,
                        qualifiedFromChampionshipChallenge = true,
                        victories3vs3 = 5,
                        victoriesSolo = 6,
                        victoriesDuo = 7,
                        bestRoboRumbleTime = 8,
                        bestTimeAsBigBrawler = 9,
                        totalPrestigeLevel = 10,
                        club = PlayerClubEmbeddable("#OLD", "Old"),
                        fame = 11,
                        fameTierName = "OLD",
                        rankedSeasonId = 12,
                        rankedRank = PlayerRankedRankEmbeddable(13, "OLD"),
                        rankedElo = 14,
                        highestSeasonRankedRank = PlayerRankedRankEmbeddable(15, "OLD"),
                        highestSeasonRankedElo = 16,
                        highestAllTimeRankedRank = PlayerRankedRankEmbeddable(17, "OLD"),
                        highestAllTimeRankedElo = 18,
                    ),
            )

        existing.update(response)
        val created = Player.create(response)

        assertThat(created.entity).usingRecursiveComparison().isEqualTo(existing.entity)
    }

    @Test
    fun `경쟁전 기록 없는 응답으로 만들면 0 과 빈 문자열을 담는다`() {
        val entity = Player.create(createResponse(fameTierName = "GLOBAL FAME I")).entity

        assertThat(entity.rankedRank.name).isEmpty()
        assertThat(entity.highestSeasonRankedRank.name).isEmpty()
        assertThat(entity.highestAllTimeRankedRank.name).isEmpty()
        assertThat(entity.fame).isZero()
        assertThat(entity.rankedSeasonId).isZero()
        assertThat(entity.rankedRank.value).isZero()
        assertThat(entity.rankedElo).isZero()
        assertThat(entity.highestSeasonRankedRank.value).isZero()
        assertThat(entity.highestSeasonRankedElo).isZero()
        assertThat(entity.highestAllTimeRankedRank.value).isZero()
        assertThat(entity.highestAllTimeRankedElo).isZero()
    }

    @Test
    fun `명성 등급 이름이 없으면 빈 문자열을 담는다`() {
        val entity = Player.create(createResponse(fameTierName = null)).entity

        assertThat(entity.fameTierName).isEmpty()
    }

    @Test
    fun `만들 때 브롤러의 연승과 스킨을 담는다`() {
        val response =
            createResponse(
                brawlers =
                    listOf(
                        BrawlerStatResponse(
                            id = 16000000L,
                            name = "SHELLY",
                            power = 11,
                            rank = 20,
                            trophies = 500,
                            highestTrophies = 600,
                            prestigeLevel = 0,
                            maxWinStreak = 9,
                            currentWinStreak = 4,
                            buffies = BrawlerBuffiesResponse(hyperCharge = false, gadget = false, starPower = false),
                            skin = SkinResponse(id = 29000123L, name = "Bandita Shelly"),
                            gears = emptyList(),
                            starPowers = emptyList(),
                            gadgets = emptyList(),
                            hyperCharges = emptyList(),
                        ),
                    ),
            )
        val player = Player.create(response)

        player.update(response)

        val brawler = player.brawlers.single()
        assertThat(brawler.currentWinStreak).isEqualTo(4)
        assertThat(brawler.maxWinStreak).isEqualTo(9)
        assertThat(brawler.skin.brawlStarsId).isEqualTo(29000123L)
        assertThat(brawler.skin.name).isEqualTo("Bandita Shelly")
    }

    @Test
    fun `스킨이 없는 브롤러 응답은 스킨 0 과 빈 이름으로 담는다`() {
        val response =
            createResponse(
                brawlers =
                    listOf(
                        BrawlerStatResponse(
                            id = 16000000L,
                            name = "SHELLY",
                            power = 11,
                            rank = 20,
                            trophies = 500,
                            highestTrophies = 600,
                            prestigeLevel = 0,
                            buffies = BrawlerBuffiesResponse(hyperCharge = false, gadget = false, starPower = false),
                            skin = null,
                            gears = emptyList(),
                            starPowers = emptyList(),
                            gadgets = emptyList(),
                            hyperCharges = emptyList(),
                        ),
                    ),
            )
        val player = Player.create(response)

        player.update(response)

        val brawler = player.brawlers.single()
        assertThat(brawler.currentWinStreak).isZero()
        assertThat(brawler.maxWinStreak).isZero()
        assertThat(brawler.skin.brawlStarsId).isZero()
        assertThat(brawler.skin.name).isEmpty()
    }

    private fun createResponse(
        fame: Int = 0,
        fameTierName: String? = null,
        rankedSeasonId: Int = 0,
        rankedRank: Int = 0,
        rankedRankName: String? = null,
        rankedElo: Int = 0,
        highestSeasonRankedRank: Int = 0,
        highestSeasonRankedRankName: String? = null,
        highestSeasonRankedElo: Int = 0,
        highestAllTimeRankedRank: Int = 0,
        highestAllTimeRankedRankName: String? = null,
        highestAllTimeRankedElo: Int = 0,
        brawlers: List<BrawlerStatResponse> = emptyList(),
    ) = PlayerResponse(
        tag = "#TAG",
        name = "Test",
        nameColor = null,
        icon = PlayerIconResponse(id = 1L),
        trophies = 1000,
        highestTrophies = 1200,
        expLevel = 50,
        expPoints = 5000,
        isQualifiedFromChampionshipChallenge = false,
        victories3vs3 = 10,
        victoriesSolo = 5,
        victoriesDuo = 3,
        bestRoboRumbleTime = 0,
        bestTimeAsBigBrawler = 0,
        totalPrestigeLevel = 0,
        club = null,
        brawlers = brawlers,
        fame = fame,
        fameTierName = fameTierName,
        rankedSeasonId = rankedSeasonId,
        rankedRank = rankedRank,
        rankedRankName = rankedRankName,
        rankedElo = rankedElo,
        highestSeasonRankedRank = highestSeasonRankedRank,
        highestSeasonRankedRankName = highestSeasonRankedRankName,
        highestSeasonRankedElo = highestSeasonRankedElo,
        highestAllTimeRankedRank = highestAllTimeRankedRank,
        highestAllTimeRankedRankName = highestAllTimeRankedRankName,
        highestAllTimeRankedElo = highestAllTimeRankedElo,
    )
}
