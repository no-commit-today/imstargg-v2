package com.imstargg.worker.brawlstars.application.club

import com.imstargg.CoreWorkerContextTest
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.ClubResponse
import com.imstargg.core.enums.ClubStatus
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.ClubEntityFixture.Companion.aClubEntity
import com.imstargg.worker.brawlstars.domain.ClubSyncResult
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException

class ClubSyncServiceTest(
    private val sut: ClubSyncService,
    private val brawlStarsClient: BrawlStarsClient,
    private val clubRepository: ClubJpaRepository,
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
        val tag = "#CSYNC1"
        every { brawlStarsClient.getClub(tag) } returns createClubResponse(tag)

        // when
        val result = sut.sync(tag)

        // then
        assertThat(result).isEqualTo(ClubSyncResult.Synced)
        assertThat(clubRepository.findByBrawlStarsTag(tag)).isNotNull()
    }

    @Test
    fun `클럽 조회가 404 면 클럽을 DELETED 로 바꾸고 NotFound 를 돌려준다`() {
        // given
        val tag = "#CSYNC404"
        clubRepository.save(aClubEntity().withBrawlStarsTag(tag).build())
        every { brawlStarsClient.getClub(tag) } throws
            HttpClientErrorException.create(HttpStatus.NOT_FOUND, "Not Found", HttpHeaders(), ByteArray(0), null)

        // when
        val result = sut.sync(tag)

        // then
        assertThat(result).isEqualTo(ClubSyncResult.NotFound)
        assertThat(clubRepository.findByBrawlStarsTag(tag)!!.status).isEqualTo(ClubStatus.DELETED)
    }

    @Test
    fun `503 이면 점검을 등록하고 UnderMaintenance 를 돌려준다`() {
        // given
        val tag = "#CSYNC503"
        every { brawlStarsClient.getClub(tag) } throws
            HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "Service Unavailable", HttpHeaders(), ByteArray(0), null)

        // when
        val result = sut.sync(tag)

        // then
        assertThat(result).isEqualTo(ClubSyncResult.UnderMaintenance)
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(1)
    }

    @Test
    fun `그 밖의 예외는 그대로 올린다`() {
        // given
        val tag = "#CSYNC500"
        every { brawlStarsClient.getClub(tag) } throws IllegalStateException("실패")

        // when
        val thrown = catchThrowableOfType(IllegalStateException::class.java) { sut.sync(tag) }

        // then
        assertThat(thrown).hasMessage("실패")
    }

    private fun createClubResponse(tag: String) =
        ClubResponse(
            tag = tag,
            name = "동기화 클럽",
            description = "설명",
            type = "open",
            badgeId = 8000000L,
            requiredTrophies = 0,
            trophies = 1000,
            members = emptyList(),
        )
}
