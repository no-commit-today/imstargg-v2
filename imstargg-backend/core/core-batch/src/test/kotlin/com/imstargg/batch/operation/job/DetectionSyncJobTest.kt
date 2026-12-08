package com.imstargg.batch.operation.job

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.support.alert.AlertManager
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlStarsApiBrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.BrawlStarsApiEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BrawlStarsApiEventModeJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.ninjasquad.springmockk.MockkBean
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.batch.core.BatchStatus
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.parameters.JobParameters
import org.springframework.batch.core.launch.JobOperator
import org.springframework.beans.factory.annotation.Qualifier
import java.time.Instant

/**
 * 운영 CronJob 은 `--job.name=brawlerSyncJob`·`--job.name=battleEventModeSyncJob` 으로 띄운다.
 * 감지는 공식 API 를 부르지 않고 저장된 목록을 읽으므로, 잡의 이름과 배선이 그대로이고 끝나는지만 본다.
 */
class DetectionSyncJobTest(
    private val jobOperator: JobOperator,
    @param:Qualifier(BrawlerSyncJobConfig.JOB_NAME) private val brawlerSyncJob: Job,
    @param:Qualifier(BattleEventModeSyncJobConfig.JOB_NAME) private val battleEventModeSyncJob: Job,
    private val apiBrawlerRepository: BrawlStarsApiBrawlerJpaRepository,
    private val apiEventModeRepository: BrawlStarsApiEventModeJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @MockkBean(relaxUnitFun = true)
    private lateinit var alertManager: AlertManager

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `잡 이름은 운영 CronJob 이 부르는 그대로다`() {
        assertThat(brawlerSyncJob.name).isEqualTo("brawlerSyncJob")
        assertThat(battleEventModeSyncJob.name).isEqualTo("battleEventModeSyncJob")
    }

    @Test
    fun `저장된 목록이 비어 있어도 두 잡은 건너뜀 경고만 하나씩 보내고 끝난다`() {
        val brawlerExecution = jobOperator.start(brawlerSyncJob, JobParameters())
        val modeExecution = jobOperator.start(battleEventModeSyncJob, JobParameters())

        assertThat(brawlerExecution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(modeExecution.status).isEqualTo(BatchStatus.COMPLETED)
        verify(exactly = 2) { alertManager.alert(any()) }
    }

    @Test
    fun `저장된 목록에 신규가 있으면 두 잡이 각각 알림을 보내고 끝난다`() {
        // given
        val collectedAt = Instant.parse("2026-12-09T22:30:00Z")
        apiBrawlerRepository.save(BrawlStarsApiBrawlerEntity(brawlStarsId = 16000000, name = "Shelly", collectedAt = collectedAt))
        apiEventModeRepository.save(BrawlStarsApiEventModeEntity(brawlStarsId = 1, name = "GEM GRAB", collectedAt = collectedAt))

        // when
        val brawlerExecution = jobOperator.start(brawlerSyncJob, JobParameters())
        val modeExecution = jobOperator.start(battleEventModeSyncJob, JobParameters())

        // then
        assertThat(brawlerExecution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(modeExecution.status).isEqualTo(BatchStatus.COMPLETED)
        verify(exactly = 2) { alertManager.alert(any()) }
    }
}
