package com.imstargg.worker.brawlstars.application.player

import com.imstargg.CoreWorkerContextTest
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.BrawlerStatResponse
import com.imstargg.client.brawlstars.response.ListResponse
import com.imstargg.client.brawlstars.response.PlayerClubResponse
import com.imstargg.client.brawlstars.response.PlayerIconResponse
import com.imstargg.client.brawlstars.response.PlayerResponse
import com.imstargg.core.enums.PlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import com.imstargg.worker.brawlstars.domain.PlayerSyncResult
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException

class PlayerSyncServiceTest(
    private val sut: PlayerSyncService,
    private val brawlStarsClient: BrawlStarsClient,
    private val playerRepository: PlayerJpaRepository,
    private val brawlStarsApiMaintenanceRepository: BrawlStarsApiMaintenanceJpaRepository,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `반영하면 Synced 를 돌려준다`() {
        // given
        val tag = "#PSYNC1"
        every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
        every { brawlStarsClient.getPlayerRecentBattles(tag) } returns ListResponse(items = emptyList(), paging = null)

        // when
        val result = sut.sync(tag)

        // then
        assertThat(result).isEqualTo(PlayerSyncResult.Synced(emptyList()))
        assertThat(playerRepository.findByBrawlStarsTag(tag)!!.status).isEqualTo(PlayerStatus.ACTIVE)
    }

    @Test
    fun `플레이어 조회가 404 면 플레이어를 DELETED 로 바꾸고 NotFound 를 돌려준다`() {
        // given
        val tag = "#PSYNC404"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
        every { brawlStarsClient.getPlayerInformation(tag) } throws notFound()

        // when
        val result = sut.sync(tag)

        // then
        assertThat(result).isEqualTo(PlayerSyncResult.NotFound)
        assertThat(playerRepository.findByBrawlStarsTag(tag)!!.status).isEqualTo(PlayerStatus.DELETED)
    }

    @Test
    fun `503 이면 점검을 등록하고 UnderMaintenance 를 돌려준다`() {
        // given
        val tag = "#PSYNC503"
        every { brawlStarsClient.getPlayerInformation(tag) } throws serviceUnavailable()

        // when
        val result = sut.sync(tag)

        // then
        assertThat(result).isEqualTo(PlayerSyncResult.UnderMaintenance)
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(1)
    }

    @Test
    fun `battlelog 가 503 이어도 점검을 등록하고 UnderMaintenance 를 돌려준다`() {
        // given
        val tag = "#PSYNCBL503"
        every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
        every { brawlStarsClient.getPlayerRecentBattles(tag) } throws serviceUnavailable()

        // when
        val result = sut.sync(tag)

        // then
        assertThat(result).isEqualTo(PlayerSyncResult.UnderMaintenance)
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(1)
    }

    @Test
    fun `그 밖의 예외는 그대로 올린다`() {
        // given
        val tag = "#PSYNC429"
        every { brawlStarsClient.getPlayerInformation(tag) } throws
            HttpClientErrorException.create(HttpStatus.TOO_MANY_REQUESTS, "Too Many Requests", HttpHeaders(), ByteArray(0), null)

        // when
        val thrown = catchThrowableOfType(HttpClientErrorException.TooManyRequests::class.java) { sut.sync(tag) }

        // then
        assertThat(thrown).isNotNull()
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(0)
    }

    private fun notFound(): HttpClientErrorException =
        HttpClientErrorException.create(HttpStatus.NOT_FOUND, "Not Found", HttpHeaders(), ByteArray(0), null)

    private fun serviceUnavailable(): HttpServerErrorException =
        HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "Service Unavailable", HttpHeaders(), ByteArray(0), null)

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
