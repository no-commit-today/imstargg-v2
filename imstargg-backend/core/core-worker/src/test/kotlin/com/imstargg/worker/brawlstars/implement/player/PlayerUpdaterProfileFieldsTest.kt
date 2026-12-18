package com.imstargg.worker.brawlstars.implement.player

import com.imstargg.CoreWorkerContextTest
import com.imstargg.client.brawlstars.response.BrawlerBuffiesResponse
import com.imstargg.client.brawlstars.response.BrawlerStatResponse
import com.imstargg.client.brawlstars.response.PlayerIconResponse
import com.imstargg.client.brawlstars.response.PlayerResponse
import com.imstargg.client.brawlstars.response.SkinResponse
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test

class PlayerUpdaterProfileFieldsTest(
    private val sut: PlayerUpdater,
    private val cleanUp: CleanUp,
    private val playerRepository: PlayerJpaRepository,
    private val playerBrawlerRepository: PlayerBrawlerJpaRepository,
) : CoreWorkerContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `갱신하면 명성·경쟁전 값이 새 응답 값으로 바뀐다`() {
        val tag = "#PROFILE1"
        sut.update(
            createPlayerResponse(
                tag = tag,
                fame = 10,
                fameTierName = "GLOBAL FAME I",
                rankedSeasonId = 6,
                rankedRank = 5,
                rankedRankName = "GOLD I",
                rankedElo = 1000,
                highestSeasonRankedRank = 6,
                highestSeasonRankedRankName = "GOLD II",
                highestSeasonRankedElo = 1100,
                highestAllTimeRankedRank = 7,
                highestAllTimeRankedRankName = "GOLD III",
                highestAllTimeRankedElo = 1200,
            ),
            emptyList(),
        )

        sut.update(
            createPlayerResponse(
                tag = tag,
                fame = 2000,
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
            ),
            emptyList(),
        )

        val entity = playerRepository.findAll().single()
        assertThat(entity.fame).isEqualTo(2000)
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
    fun `기록 있던 플레이어가 경쟁전 기록 없는 응답을 받으면 랭크는 0 과 빈 문자열로 돌아가고 명성 등급은 그대로다`() {
        val tag = "#PROFILE2"
        saveRankedPlayer(tag)

        sut.update(createPlayerResponse(tag = tag, fameTierName = "GLOBAL FAME I"), emptyList())

        val entity = playerRepository.findAll().single()
        assertThat(entity.fameTierName).isEqualTo("GLOBAL FAME I")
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
    fun `기록 있던 플레이어가 새 필드가 모두 빠진 응답을 받으면 명성 등급도 빈 문자열로 돌아간다`() {
        val tag = "#PROFILE2B"
        saveRankedPlayer(tag)

        sut.update(createPlayerResponse(tag = tag, fameTierName = null), emptyList())

        val entity = playerRepository.findAll().single()
        assertThat(entity.fameTierName).isEmpty()
        assertThat(entity.rankedRank.name).isEmpty()
        assertThat(entity.rankedRank.value).isZero()
        assertThat(entity.fame).isZero()
    }

    private fun saveRankedPlayer(tag: String) {
        sut.update(
            createPlayerResponse(
                tag = tag,
                fame = 10,
                fameTierName = "GLOBAL FAME I",
                rankedSeasonId = 6,
                rankedRank = 5,
                rankedRankName = "GOLD I",
                rankedElo = 1000,
                highestSeasonRankedRank = 6,
                highestSeasonRankedRankName = "GOLD II",
                highestSeasonRankedElo = 1100,
                highestAllTimeRankedRank = 7,
                highestAllTimeRankedRankName = "GOLD III",
                highestAllTimeRankedElo = 1200,
            ),
            emptyList(),
        )
    }

    @Test
    fun `갱신하면 기존 브롤러의 연승과 스킨이 바뀐다`() {
        val tag = "#PROFILE3"
        sut.update(
            createPlayerResponse(
                tag = tag,
                brawlers =
                    listOf(
                        createBrawlerStatResponse(
                            brawlerId = 1L,
                            currentWinStreak = 1,
                            maxWinStreak = 2,
                            skinId = 29000001L,
                            skinName = "Default",
                        ),
                    ),
            ),
            emptyList(),
        )

        sut.update(
            createPlayerResponse(
                tag = tag,
                brawlers =
                    listOf(
                        createBrawlerStatResponse(
                            brawlerId = 1L,
                            currentWinStreak = 4,
                            maxWinStreak = 9,
                            skinId = 29000123L,
                            skinName = "Bandita Shelly",
                        ),
                    ),
            ),
            emptyList(),
        )

        val brawler = playerBrawlerRepository.findAll().single()
        assertThat(brawler.currentWinStreak).isEqualTo(4)
        assertThat(brawler.maxWinStreak).isEqualTo(9)
        assertThat(brawler.skin.brawlStarsId).isEqualTo(29000123L)
        assertThat(brawler.skin.name).isEqualTo("Bandita Shelly")
    }

    private fun createPlayerResponse(
        tag: String,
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
        tag = tag,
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

    private fun createBrawlerStatResponse(
        brawlerId: Long,
        currentWinStreak: Int,
        maxWinStreak: Int,
        skinId: Long,
        skinName: String,
    ) = BrawlerStatResponse(
        id = brawlerId,
        name = "Brawler$brawlerId",
        power = 11,
        rank = 20,
        trophies = 500,
        highestTrophies = 600,
        prestigeLevel = 0,
        maxWinStreak = maxWinStreak,
        currentWinStreak = currentWinStreak,
        buffies = BrawlerBuffiesResponse(hyperCharge = false, gadget = false, starPower = false),
        skin = SkinResponse(id = skinId, name = skinName),
        gears = emptyList(),
        starPowers = emptyList(),
        gadgets = emptyList(),
        hyperCharges = emptyList(),
    )
}
