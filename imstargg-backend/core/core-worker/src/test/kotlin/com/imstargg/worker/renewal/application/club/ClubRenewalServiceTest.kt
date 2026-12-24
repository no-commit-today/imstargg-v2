package com.imstargg.worker.renewal.application.club

import com.imstargg.CoreWorkerContextTest
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.ClubResponse
import com.imstargg.core.enums.ClubStatus
import com.imstargg.core.enums.RenewalStatus
import com.imstargg.core.enums.RenewalType
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.system.BrawlStarsApiMaintenanceEntity
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import com.imstargg.infrastructure.db.core.renewal.repository.RenewalJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.ClubEntityFixture.Companion.aClubEntity
import com.imstargg.infrastructure.db.core.test.fixture.RenewalEntityFixture.Companion.aRenewalEntity
import io.mockk.every
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException
import java.time.Clock
import java.time.Duration

class ClubRenewalServiceTest(
    private val sut: ClubRenewalService,
    private val brawlStarsClient: BrawlStarsClient,
    private val clubRepository: ClubJpaRepository,
    private val renewalRepository: RenewalJpaRepository,
    private val brawlStarsApiMaintenanceRepository: BrawlStarsApiMaintenanceJpaRepository,
    private val jdbcTemplate: JdbcTemplate,
    private val clock: Clock,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `클럽을 반영하면 renewal 을 COMPLETED 로 끝낸다`() {
        // given
        val tag = "#CLUBOK"
        savePendingRenewal(tag)

        every { brawlStarsClient.getClub(tag) } returns createClubResponse(tag)

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.CLUB)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.COMPLETED)
        assertThat(clubRepository.findByBrawlStarsTag(tag)!!.name).isEqualTo("갱신 클럽")
    }

    @Test
    fun `삭제 상태인 클럽을 다시 받으면 renewal 을 COMPLETED 로 끝내고 클럽을 ACTIVE 로 되돌린다`() {
        // given
        val tag = "#CLUBBACK"
        clubRepository.save(aClubEntity().withBrawlStarsTag(tag).withStatus(ClubStatus.DELETED).build())
        savePendingRenewal(tag)

        every { brawlStarsClient.getClub(tag) } returns createClubResponse(tag)

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.CLUB)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.COMPLETED)
        assertThat(clubRepository.findByBrawlStarsTag(tag)!!.status).isEqualTo(ClubStatus.ACTIVE)
    }

    @Test
    fun `클럽 404 뒤 NOT_FOUND 전이가 버전 충돌로 실패해도 클럽의 삭제 표시는 남는다`() {
        // given - 삭제 표시와 NOT_FOUND 전이는 따로 커밋된다
        val tag = "#CLUB404CONFLICT"
        clubRepository.save(aClubEntity().withBrawlStarsTag(tag).build())
        savePendingRenewal(tag)

        every { brawlStarsClient.getClub(tag) } answers {
            jdbcTemplate.update("update renewal set version = version + 1 where brawlstars_tag = ?", tag)
            throw notFound()
        }

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.CLUB)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.EXECUTING)
        assertThat(clubRepository.findByBrawlStarsTag(tag)!!.status).isEqualTo(ClubStatus.DELETED)
    }

    @Test
    fun `클럽 조회가 404 면 renewal 을 NOT_FOUND 로 끝내고 클럽을 DELETED 로 바꾼다`() {
        // given
        val tag = "#CLUB404"
        clubRepository.save(aClubEntity().withBrawlStarsTag(tag).build())
        val renewal = aRenewalEntity().withBrawlStarsTag(tag).withType(RenewalType.CLUB).build()
        renewal.toPending()
        renewalRepository.save(renewal)

        every { brawlStarsClient.getClub(tag) } throws notFound()

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.CLUB)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.NOT_FOUND)
        assertThat(clubRepository.findByBrawlStarsTag(tag)!!.status).isEqualTo(ClubStatus.DELETED)
    }

    @Test
    fun `503 이면 점검을 등록하고 renewal 을 FAILED 로 끝낸다`() {
        // given
        val tag = "#CLUB503"
        val renewal = aRenewalEntity().withBrawlStarsTag(tag).withType(RenewalType.CLUB).build()
        renewal.toPending()
        renewalRepository.save(renewal)

        every { brawlStarsClient.getClub(tag) } throws serviceUnavailable()

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.CLUB)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.FAILED)
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(1)
    }

    @Test
    fun `API 점검 중이면 공식 API 를 부르지 않고 FAILED 로 끝낸다`() {
        // given
        val tag = "#CLUBMNT"
        savePendingRenewal(tag)
        val now = clock.instant()
        brawlStarsApiMaintenanceRepository.save(
            BrawlStarsApiMaintenanceEntity(
                startTime = now.minus(Duration.ofHours(1)),
                endTime = now.plus(Duration.ofHours(1)),
            ),
        )

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.CLUB)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.FAILED)
        verify(exactly = 0) { brawlStarsClient.getClub(any()) }
    }

    @Test
    fun `클럽 동기화가 그 밖의 예외를 던지면 renewal 을 FAILED 로 끝낸다`() {
        // given
        val tag = "#CLUBERR"
        savePendingRenewal(tag)

        every { brawlStarsClient.getClub(tag) } throws RuntimeException("예상 밖 실패")

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.CLUB)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.FAILED)
    }

    private fun savePendingRenewal(tag: String) {
        val renewal = aRenewalEntity().withBrawlStarsTag(tag).withType(RenewalType.CLUB).build()
        renewal.toPending()
        renewalRepository.save(renewal)
    }

    private fun createClubResponse(tag: String) =
        ClubResponse(
            tag = tag,
            name = "갱신 클럽",
            description = "설명",
            type = "open",
            badgeId = 8000000L,
            requiredTrophies = 0,
            trophies = 1000,
            members = emptyList(),
        )

    private fun notFound(): HttpClientErrorException =
        HttpClientErrorException.create(HttpStatus.NOT_FOUND, "Not Found", HttpHeaders(), ByteArray(0), null)

    private fun serviceUnavailable(): HttpServerErrorException =
        HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "Service Unavailable", HttpHeaders(), ByteArray(0), null)
}
