package com.imstargg.batch.brawlstars.job

import com.imstargg.batch.brawlstars.implement.BrawlStarsJobNames
import com.imstargg.batch.brawlstars.implement.task.BrawlerListCollectTask
import com.imstargg.batch.brawlstars.implement.task.EventModeListCollectTask
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.builder.JobBuilder
import org.springframework.batch.core.job.parameters.RunIdIncrementer
import org.springframework.batch.core.repository.JobRepository
import org.springframework.batch.core.step.Step
import org.springframework.batch.core.step.builder.StepBuilder
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration

/** 공식 API 의 브롤러 목록과 이벤트 모드 목록을 받아 저장한다. 점검 중이면 그 스텝만 넘긴다. */
@Configuration
class BrawlStarsApiListSyncJobConfig(
    private val jobRepository: JobRepository,
    private val brawlerListCollectTask: BrawlerListCollectTask,
    private val eventModeListCollectTask: EventModeListCollectTask,
) {
    companion object {
        const val JOB_NAME = BrawlStarsJobNames.BRAWL_STARS_API_LIST_SYNC_JOB
        const val BRAWLER_STEP_NAME = "brawlerListCollectStep"
        const val EVENT_MODE_STEP_NAME = "eventModeListCollectStep"
    }

    @Bean(JOB_NAME)
    fun brawlStarsApiListSyncJob(): Job =
        JobBuilder(JOB_NAME, jobRepository)
            .start(brawlerListCollectStep())
            .next(eventModeListCollectStep())
            .incrementer(RunIdIncrementer())
            .build()

    @Bean(BRAWLER_STEP_NAME)
    fun brawlerListCollectStep(): Step =
        StepBuilder(BRAWLER_STEP_NAME, jobRepository)
            .tasklet(
                BrawlStarsApiTasklet(JOB_NAME) {
                    brawlerListCollectTask.collect()
                },
            ).build()

    @Bean(EVENT_MODE_STEP_NAME)
    fun eventModeListCollectStep(): Step =
        StepBuilder(EVENT_MODE_STEP_NAME, jobRepository)
            .tasklet(
                BrawlStarsApiTasklet(JOB_NAME) {
                    eventModeListCollectTask.collect()
                },
            ).build()
}
