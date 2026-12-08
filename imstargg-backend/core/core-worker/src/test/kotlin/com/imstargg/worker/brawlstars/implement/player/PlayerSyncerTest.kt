package com.imstargg.worker.brawlstars.implement.player

import com.imstargg.CoreWorkerContextTest
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.BattleResponse
import com.imstargg.client.brawlstars.response.BattleResultBrawlerResponse
import com.imstargg.client.brawlstars.response.BattleResultPlayerResponse
import com.imstargg.client.brawlstars.response.BattleResultResponse
import com.imstargg.client.brawlstars.response.BrawlerStatResponse
import com.imstargg.client.brawlstars.response.EventResponse
import com.imstargg.client.brawlstars.response.ListResponse
import com.imstargg.client.brawlstars.response.PlayerClubResponse
import com.imstargg.client.brawlstars.response.PlayerIconResponse
import com.imstargg.client.brawlstars.response.PlayerResponse
import com.imstargg.infrastructure.db.core.brawlstars.battle.repository.BattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import io.mockk.every
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Nested
import org.junit.jupiter.api.Test
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.web.client.HttpClientErrorException
import java.time.OffsetDateTime

class PlayerSyncerTest(
    private val sut: PlayerSyncer,
    private val brawlStarsClient: BrawlStarsClient,
    private val playerRepository: PlayerJpaRepository,
    private val battleRepository: BattleJpaRepository,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Nested
    inner class Sync {
        @Test
        fun `프로필과 새 전투를 반영하고 새로 저장한 전투를 돌려준다`() {
            // given
            val tag = "#SYNC1"
            playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
            every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
            every { brawlStarsClient.getPlayerRecentBattles(tag) } returns
                ListResponse(items = listOf(createBattleResponse(tag)), paging = null)

            // when
            val result = sut.sync(tag)

            // then
            assertThat(result).hasSize(1)
            assertThat(result.single().playerBrawlStarsTag).isEqualTo(tag)
            assertThat(battleRepository.count()).isEqualTo(1)
            assertThat(playerRepository.findByBrawlStarsTag(tag)!!.expPoints).isEqualTo(5000)
        }

        @Test
        fun `이미 저장한 전투는 돌려주지 않는다`() {
            // given
            val tag = "#SYNC2"
            every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
            every { brawlStarsClient.getPlayerRecentBattles(tag) } returns
                ListResponse(items = listOf(createBattleResponse(tag)), paging = null)
            sut.sync(tag)

            // when
            val result = sut.sync(tag)

            // then
            assertThat(result).isEmpty()
            assertThat(battleRepository.count()).isEqualTo(1)
        }

        @Test
        fun `battlelog 만 404 면 프로필을 반영하고 빈 목록을 돌려준다`() {
            // given
            val tag = "#SYNCBL404"
            playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
            every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
            every { brawlStarsClient.getPlayerRecentBattles(tag) } throws notFound()

            // when
            val result = sut.sync(tag)

            // then
            assertThat(result).isEmpty()
            assertThat(playerRepository.findByBrawlStarsTag(tag)!!.expPoints).isEqualTo(5000)
            assertThat(battleRepository.count()).isEqualTo(0)
        }

        @Test
        fun `플레이어 조회가 404 면 예외를 그대로 올리고 battlelog 를 부르지 않는다`() {
            // given
            val tag = "#SYNC404"
            every { brawlStarsClient.getPlayerInformation(tag) } throws notFound()

            // when
            val thrown = catchThrowableOfType(HttpClientErrorException.NotFound::class.java) { sut.sync(tag) }

            // then
            assertThat(thrown).isNotNull()
            verify(exactly = 0) { brawlStarsClient.getPlayerRecentBattles(any()) }
        }

        @Test
        fun `battlelog 가 429 면 예외를 그대로 올리고 프로필을 반영하지 않는다`() {
            // given
            val tag = "#SYNCBL429"
            playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
            every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
            every { brawlStarsClient.getPlayerRecentBattles(tag) } throws tooManyRequests()

            // when
            val thrown = catchThrowableOfType(HttpClientErrorException.TooManyRequests::class.java) { sut.sync(tag) }

            // then
            assertThat(thrown).isNotNull()
            // 픽스처 값(expPoints 50000) 그대로다
            assertThat(playerRepository.findByBrawlStarsTag(tag)!!.expPoints).isEqualTo(50000)
        }

        @Test
        fun `battlelog 는 요청한 태그로 받고 전투는 플레이어 정보 응답의 태그로 만든다`() {
            // given - 순위 전투는 전투를 만들 때 쓴 태그가 든 팀을 찾는다. 요청 태그로 만들면 팀을 못 찾아 실패한다
            val requestTag = "#SYNCREQ"
            val responseTag = "#SYNCRES"
            every { brawlStarsClient.getPlayerInformation(requestTag) } returns createPlayerResponse(responseTag)
            every { brawlStarsClient.getPlayerRecentBattles(requestTag) } returns
                ListResponse(items = listOf(createBattleResponse(responseTag, rank = 1)), paging = null)

            // when
            val result = sut.sync(requestTag)

            // then
            assertThat(result.single().playerBrawlStarsTag).isEqualTo(responseTag)
        }
    }

    @Nested
    inner class SyncProfile {
        @Test
        fun `프로필만 반영하고 battlelog 는 부르지 않는다`() {
            // given
            val tag = "#SYNCPROFILE"
            playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
            every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)

            // when
            sut.syncProfile(tag)

            // then
            assertThat(playerRepository.findByBrawlStarsTag(tag)!!.expPoints).isEqualTo(5000)
            verify(exactly = 0) { brawlStarsClient.getPlayerRecentBattles(any()) }
        }

        @Test
        fun `플레이어 조회가 404 면 예외를 그대로 올린다`() {
            // given
            val tag = "#SYNCPROFILE404"
            every { brawlStarsClient.getPlayerInformation(tag) } throws notFound()

            // when
            val thrown = catchThrowableOfType(HttpClientErrorException.NotFound::class.java) { sut.syncProfile(tag) }

            // then
            assertThat(thrown).isNotNull()
        }
    }

    private fun notFound(): HttpClientErrorException =
        HttpClientErrorException.create(HttpStatus.NOT_FOUND, "Not Found", HttpHeaders(), ByteArray(0), null)

    private fun tooManyRequests(): HttpClientErrorException =
        HttpClientErrorException.create(HttpStatus.TOO_MANY_REQUESTS, "Too Many Requests", HttpHeaders(), ByteArray(0), null)

    private fun createBattleResponse(
        playerTag: String,
        rank: Int? = null,
    ) = BattleResponse(
        battleTime = OffsetDateTime.parse("2026-04-01T10:00:00Z"),
        event = EventResponse(id = 15000001L, mode = "knockout", modeId = 20, map = "Test Map"),
        battle =
            BattleResultResponse(
                mode = "knockout",
                type = "ranked",
                result = "victory",
                duration = 117,
                rank = rank,
                trophyChange = 8,
                starPlayer = null,
                teams = listOf(listOf(createBattlePlayer(playerTag)), listOf(createBattlePlayer("#ENEMY"))),
                players = null,
            ),
    )

    private fun createBattlePlayer(tag: String) =
        BattleResultPlayerResponse(
            tag = tag,
            name = "Test",
            brawler = BattleResultBrawlerResponse(id = 16000000L, name = "SHELLY", power = 11, trophies = 500, trophyChange = 8),
            brawlers = null,
        )

    private fun createPlayerResponse(tag: String) =
        PlayerResponse(
            tag = tag,
            name = "Test",
            nameColor = "0xff0000ff",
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
            club = PlayerClubResponse(tag = "#CLUBTEST", name = "Test Club"),
            brawlers = emptyList<BrawlerStatResponse>(),
        )
}
