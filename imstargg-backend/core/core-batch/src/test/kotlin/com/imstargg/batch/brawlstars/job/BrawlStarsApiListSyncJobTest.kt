package com.imstargg.batch.brawlstars.job

import com.imstargg.CoreBatchContextTest
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.BrawlerResponse
import com.imstargg.client.brawlstars.response.EventTypeResponse
import com.imstargg.client.brawlstars.response.ListResponse
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlStarsApiBrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BrawlStarsApiEventModeJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.batch.core.BatchStatus
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.parameters.JobParameters
import org.springframework.batch.core.launch.JobOperator
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.web.client.HttpServerErrorException

/** 운영 CronJob 은 `--job.name=brawlStarsApiListSyncJob` 으로 띄운다. 잡의 배선과 점검 처리만 본다. */
class BrawlStarsApiListSyncJobTest(
    private val jobOperator: JobOperator,
    @param:Qualifier(BrawlStarsApiListSyncJobConfig.JOB_NAME) private val job: Job,
    private val brawlStarsClient: BrawlStarsClient,
    private val brawlerRepository: BrawlStarsApiBrawlerJpaRepository,
    private val eventModeRepository: BrawlStarsApiEventModeJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `잡 이름은 운영 CronJob 이 쓰는 이름이다`() {
        assertThat(job.name).isEqualTo("brawlStarsApiListSyncJob")
    }

    @Test
    fun `두 스텝이 각각 브롤러 목록과 모드 목록을 저장한다`() {
        // given
        every { brawlStarsClient.getBrawlers() } returns
            ListResponse(
                items =
                    listOf(
                        BrawlerResponse(
                            id = 16000000,
                            name = "SHELLY",
                            starPowers = emptyList(),
                            gadgets = emptyList(),
                            hyperCharges = emptyList(),
                            gears = emptyList(),
                        ),
                    ),
                paging = null,
            )
        every { brawlStarsClient.getGameModes() } returns
            ListResponse(items = listOf(EventTypeResponse(id = 1, name = "GEM GRAB")), paging = null)

        // when
        val execution = jobOperator.start(job, JobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(brawlerRepository.findAll()).hasSize(1)
        assertThat(eventModeRepository.findAll()).hasSize(1)
    }

    @Test
    fun `브롤러 목록이 점검 중이면 그 스텝만 넘기고 모드 목록은 저장한다`() {
        // given
        every { brawlStarsClient.getBrawlers() } throws
            HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "점검", HttpHeaders(), ByteArray(0), null)
        every { brawlStarsClient.getGameModes() } returns
            ListResponse(items = listOf(EventTypeResponse(id = 1, name = "GEM GRAB")), paging = null)

        // when
        val execution = jobOperator.start(job, JobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(brawlerRepository.findAll()).isEmpty()
        assertThat(eventModeRepository.findAll()).hasSize(1)
    }
}
