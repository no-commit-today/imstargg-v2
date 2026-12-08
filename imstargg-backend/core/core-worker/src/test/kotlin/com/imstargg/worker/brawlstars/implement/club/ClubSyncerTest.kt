package com.imstargg.worker.brawlstars.implement.club

import com.imstargg.CoreWorkerContextTest
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.ClubResponse
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.ClubEntityFixture.Companion.aClubEntity
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.web.client.HttpClientErrorException

class ClubSyncerTest(
    private val sut: ClubSyncer,
    private val brawlStarsClient: BrawlStarsClient,
    private val clubRepository: ClubJpaRepository,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `클럽 정보를 받아 반영한다`() {
        // given
        val tag = "#CLUBSYNC"
        clubRepository.save(aClubEntity().withBrawlStarsTag(tag).build())
        every { brawlStarsClient.getClub(tag) } returns createClubResponse(tag)

        // when
        sut.sync(tag)

        // then
        assertThat(clubRepository.findByBrawlStarsTag(tag)!!.name).isEqualTo("동기화 클럽")
    }

    @Test
    fun `클럽 조회가 404 면 예외를 그대로 올린다`() {
        // given
        val tag = "#CLUBSYNC404"
        every { brawlStarsClient.getClub(tag) } throws
            HttpClientErrorException.create(HttpStatus.NOT_FOUND, "Not Found", HttpHeaders(), ByteArray(0), null)

        // when
        val thrown = catchThrowableOfType(HttpClientErrorException.NotFound::class.java) { sut.sync(tag) }

        // then
        assertThat(thrown).isNotNull()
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
