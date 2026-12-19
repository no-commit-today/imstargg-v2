package com.imstargg.batch.operation.job

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.operation.implement.github.GitHubClient
import com.imstargg.batch.support.alert.AlertManager
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.batch.core.BatchStatus
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.parameters.InvalidJobParametersException
import org.springframework.batch.core.job.parameters.JobParameters
import org.springframework.batch.core.job.parameters.JobParametersBuilder
import org.springframework.batch.core.launch.JobInstanceAlreadyCompleteException
import org.springframework.batch.core.launch.JobOperator
import org.springframework.beans.factory.annotation.Qualifier
import java.time.Instant

/**
 * 운영 CronJob 은 `--job.name=gameVersionAlertJob window=<UTC epoch 초 / 86400>` 로 띄운다.
 * 잡의 배선과 실행 인자만 본다. 알림 로직은 `GameVersionAlertTaskTest` 가 맡는다.
 */
class GameVersionAlertJobTest(
    private val jobOperator: JobOperator,
    @param:Qualifier(GameVersionAlertJobConfig.JOB_NAME) private val gameVersionAlertJob: Job,
) : CoreBatchContextTest() {
    @MockkBean(relaxUnitFun = true)
    private lateinit var alertManager: AlertManager

    @MockkBean
    private lateinit var gitHubClient: GitHubClient

    @BeforeEach
    fun setUp() {
        every { gitHubClient.getCommits(repository = any(), branch = any(), since = any(), until = any()) } returns emptyList()
    }

    @Test
    fun `실행 인자로 받은 window 의 구간을 읽고 끝난다`() {
        // when
        val execution = jobOperator.start(gameVersionAlertJob, windowParameters("20762"))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        verify(exactly = 1) {
            gitHubClient.getCommits(
                repository = "tailsjs/brawl-stars-assets",
                branch = "master",
                since = Instant.parse("2026-11-04T00:40:00Z"),
                until = Instant.parse("2026-11-05T00:40:00Z"),
            )
        }
    }

    @Test
    fun `window 없이 실행하면 인자 검증에서 실패한다`() {
        assertThatThrownBy { jobOperator.start(gameVersionAlertJob, JobParameters()) }
            .isInstanceOf(InvalidJobParametersException::class.java)
    }

    @Test
    fun `같은 window 로 다시 실행하면 이미 끝난 실행이라 다시 돌지 않는다`() {
        // given
        jobOperator.start(gameVersionAlertJob, windowParameters("20763"))

        // when, then
        assertThatThrownBy { jobOperator.start(gameVersionAlertJob, windowParameters("20763")) }
            .isInstanceOf(JobInstanceAlreadyCompleteException::class.java)
        verify(exactly = 1) { gitHubClient.getCommits(repository = any(), branch = any(), since = any(), until = any()) }
    }

    private fun windowParameters(window: String): JobParameters =
        JobParametersBuilder()
            .addString("window", window)
            .toJobParameters()
}
