package com.imstargg.batch.brawlstars.job

import com.imstargg.CoreBatchContextTest
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.ClubResponse
import com.imstargg.client.brawlstars.response.PlayerIconResponse
import com.imstargg.client.brawlstars.response.PlayerResponse
import com.imstargg.core.enums.Country
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingJpaRepository
import com.imstargg.infrastructure.db.core.renewal.repository.RenewalJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.ClubEntityFixture.Companion.aClubEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubRankingEntityFixture.Companion.aClubRankingEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubRankingItemEntityFixture.Companion.aClubRankingItemEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerRankingEntityFixture.Companion.aPlayerRankingEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerRankingItemEntityFixture.Companion.aPlayerRankingItemEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerRankingItemEntityFixture.Companion.defaultRankingPlayerEmbeddable
import io.mockk.every
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.batch.core.BatchStatus
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.JobExecution
import org.springframework.batch.core.job.parameters.InvalidJobParametersException
import org.springframework.batch.core.job.parameters.JobParameters
import org.springframework.batch.core.job.parameters.JobParametersBuilder
import org.springframework.batch.core.launch.JobOperator
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException

/** 운영 CronJob 은 `--job.name=rankingProfileCollectJob date=<KST 오늘>` 로 띄운다. */
@ExtendWith(OutputCaptureExtension::class)
class RankingProfileCollectJobTest(
    private val jobOperator: JobOperator,
    @param:Qualifier(RankingProfileCollectJobConfig.JOB_NAME) private val job: Job,
    private val brawlStarsClient: BrawlStarsClient,
    private val clubRankingJpaRepository: ClubRankingJpaRepository,
    private val clubRankingItemJpaRepository: ClubRankingItemJpaRepository,
    private val playerRankingJpaRepository: PlayerRankingJpaRepository,
    private val playerRankingItemJpaRepository: PlayerRankingItemJpaRepository,
    private val clubJpaRepository: ClubJpaRepository,
    private val playerJpaRepository: PlayerJpaRepository,
    private val renewalJpaRepository: RenewalJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `랭킹에 오른 클럽과 플레이어를 저장하고 전투와 갱신 기록은 만들지 않는다`() {
        // given
        saveClubRanking("#C1")
        savePlayerRanking("#P1")
        every { brawlStarsClient.getClub("#C1") } returns aClubResponse(tag = "#C1")
        every { brawlStarsClient.getPlayerInformation("#P1") } returns aPlayerResponse(tag = "#P1")

        // when
        val execution = start(date = "2026-01-01")

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(clubJpaRepository.findAll().map { it.brawlStarsTag }).containsExactly("#C1")
        assertThat(playerJpaRepository.findAll().map { it.brawlStarsTag }).containsExactly("#P1")
        assertThat(renewalJpaRepository.findAll()).isEmpty()
        verify(exactly = 0) { brawlStarsClient.getPlayerRecentBattles(any()) }
    }

    @Test
    fun `이미 저장된 대상은 부르지도 고치지도 않는다`() {
        // given
        saveClubRanking("#C1")
        savePlayerRanking("#P1")
        clubJpaRepository.save(aClubEntity().withBrawlStarsTag("#C1").withName("그대로").build())
        playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#P1").withName("그대로").build())

        // when
        val execution = start(date = "2026-01-02")

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        verify(exactly = 0) { brawlStarsClient.getClub(any()) }
        verify(exactly = 0) { brawlStarsClient.getPlayerInformation(any()) }
        assertThat(clubJpaRepository.findAll().single().name).isEqualTo("그대로")
        assertThat(playerJpaRepository.findAll().single().name).isEqualTo("그대로")
    }

    @Test
    fun `게임에 없는 태그는 넘어간다`(output: CapturedOutput) {
        // given
        saveClubRanking("#C_NONE", "#C1")
        savePlayerRanking("#P_NONE", "#P1")
        every { brawlStarsClient.getClub("#C_NONE") } throws notFound()
        every { brawlStarsClient.getClub("#C1") } returns aClubResponse(tag = "#C1")
        every { brawlStarsClient.getPlayerInformation("#P_NONE") } throws notFound()
        every { brawlStarsClient.getPlayerInformation("#P1") } returns aPlayerResponse(tag = "#P1")

        // when
        val execution = start(date = "2026-01-03")

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(clubJpaRepository.findAll().map { it.brawlStarsTag }).containsExactly("#C1")
        assertThat(playerJpaRepository.findAll().map { it.brawlStarsTag }).containsExactly("#P1")
        assertThat(output.out)
            .contains("[clubProfileCollectStep] 대상 2건 - 저장 1건, 이미 있음 0건, 없음 1건, 실패 0건")
            .contains("[playerProfileCollectStep] 대상 2건 - 저장 1건, 이미 있음 0건, 없음 1건, 실패 0건")
    }

    @Test
    fun `받는 사이 다른 쪽이 먼저 저장했으면 그대로 둔다`(output: CapturedOutput) {
        // given
        saveClubRanking("#C1")
        savePlayerRanking("#P1")
        every { brawlStarsClient.getClub("#C1") } answers {
            clubJpaRepository.save(aClubEntity().withBrawlStarsTag("#C1").withName("먼저 저장").build())
            aClubResponse(tag = "#C1")
        }
        every { brawlStarsClient.getPlayerInformation("#P1") } answers {
            playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#P1").withName("먼저 저장").build())
            aPlayerResponse(tag = "#P1")
        }

        // when
        val execution = start(date = "2026-01-04")

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(clubJpaRepository.findAll().single().name).isEqualTo("먼저 저장")
        assertThat(playerJpaRepository.findAll().single().name).isEqualTo("먼저 저장")
        assertThat(output.out)
            .contains("[clubProfileCollectStep] 대상 1건 - 저장 0건, 이미 있음 1건, 없음 0건, 실패 0건")
            .contains("[playerProfileCollectStep] 대상 1건 - 저장 0건, 이미 있음 1건, 없음 0건, 실패 0건")
    }

    @Test
    fun `저장할 수 없는 값이면 실패로 세고 이어 간다`(output: CapturedOutput) {
        // given
        val tooLongName = "가".repeat(106)
        saveClubRanking("#C_LONG", "#C1")
        savePlayerRanking("#P_LONG", "#P1")
        every { brawlStarsClient.getClub("#C_LONG") } returns aClubResponse(tag = "#C_LONG").copy(name = tooLongName)
        every { brawlStarsClient.getClub("#C1") } returns aClubResponse(tag = "#C1")
        every { brawlStarsClient.getPlayerInformation("#P_LONG") } returns
            aPlayerResponse(tag = "#P_LONG").copy(name = tooLongName)
        every { brawlStarsClient.getPlayerInformation("#P1") } returns aPlayerResponse(tag = "#P1")

        // when
        val execution = start(date = "2026-01-05")

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(clubJpaRepository.findAll().map { it.brawlStarsTag }).containsExactly("#C1")
        assertThat(playerJpaRepository.findAll().map { it.brawlStarsTag }).containsExactly("#P1")
        assertThat(output.out)
            .contains("[clubProfileCollectStep] 대상 2건 - 저장 1건, 이미 있음 0건, 없음 0건, 실패 1건")
            .contains("[playerProfileCollectStep] 대상 2건 - 저장 1건, 이미 있음 0건, 없음 0건, 실패 1건")
    }

    @Test
    fun `점검이면 정상으로 끝난다`() {
        // given
        saveClubRanking("#C1")
        savePlayerRanking("#P1")
        every { brawlStarsClient.getClub(any()) } throws serviceUnavailable()
        every { brawlStarsClient.getPlayerInformation(any()) } throws serviceUnavailable()

        // when
        val execution = start(date = "2026-01-06")

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(clubJpaRepository.findAll()).isEmpty()
        assertThat(playerJpaRepository.findAll()).isEmpty()
    }

    @Test
    fun `date 가 없으면 시작하지 않는다`() {
        // when
        val ex =
            catchThrowableOfType(InvalidJobParametersException::class.java) {
                jobOperator.start(job, JobParameters())
            }

        // then
        assertThat(ex).isNotNull()
    }

    // 같은 date 로 끝난 실행은 다시 시작되지 않으므로 시험마다 다른 날짜를 쓴다
    private fun start(date: String): JobExecution = jobOperator.start(job, JobParametersBuilder().addString("date", date).toJobParameters())

    private fun saveClubRanking(vararg tags: String) {
        val ranking = clubRankingJpaRepository.save(aClubRankingEntity().withCountry(Country.GLOBAL).build())
        clubRankingItemJpaRepository.saveAll(
            tags.mapIndexed { index, tag ->
                aClubRankingItemEntity()
                    .withClubRanking(ranking)
                    .withRank(index + 1)
                    .withBrawlStarsTag(tag)
                    .build()
            },
        )
    }

    private fun savePlayerRanking(vararg tags: String) {
        val ranking = playerRankingJpaRepository.save(aPlayerRankingEntity().withCountry(Country.GLOBAL).build())
        playerRankingItemJpaRepository.saveAll(
            tags.mapIndexed { index, tag ->
                aPlayerRankingItemEntity()
                    .withPlayerRanking(ranking)
                    .withRank(index + 1)
                    .withPlayer(defaultRankingPlayerEmbeddable().copy(brawlStarsTag = tag))
                    .build()
            },
        )
    }

    private fun aClubResponse(tag: String) =
        ClubResponse(
            tag = tag,
            name = "클럽",
            description = "설명",
            type = "open",
            badgeId = 8000001,
            requiredTrophies = 0,
            trophies = 1000,
            members = emptyList(),
        )

    private fun aPlayerResponse(tag: String) =
        PlayerResponse(
            tag = tag,
            name = "플레이어",
            nameColor = null,
            icon = PlayerIconResponse(id = 28000001),
            trophies = 0,
            highestTrophies = 0,
            expLevel = 0,
            expPoints = 0,
            isQualifiedFromChampionshipChallenge = false,
            victories3vs3 = 0,
            victoriesSolo = 0,
            victoriesDuo = 0,
            bestRoboRumbleTime = 0,
            bestTimeAsBigBrawler = 0,
            totalPrestigeLevel = 0,
            club = null,
            brawlers = emptyList(),
        )

    private fun notFound(): HttpClientErrorException =
        HttpClientErrorException.create(HttpStatus.NOT_FOUND, "없음", HttpHeaders(), ByteArray(0), null)

    private fun serviceUnavailable(): HttpServerErrorException =
        HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "점검", HttpHeaders(), ByteArray(0), null)
}
