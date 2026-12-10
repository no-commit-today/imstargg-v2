package com.imstargg.batch.operation.job

import com.imstargg.batch.operation.implement.OperationJobNames
import com.imstargg.batch.operation.implement.task.BrawlerSyncTask
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.builder.JobBuilder
import org.springframework.batch.core.job.parameters.RunIdIncrementer
import org.springframework.batch.core.repository.JobRepository
import org.springframework.batch.core.step.Step
import org.springframework.batch.core.step.builder.StepBuilder
import org.springframework.batch.core.step.tasklet.Tasklet
import org.springframework.batch.infrastructure.repeat.RepeatStatus
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration

@Configuration
class BrawlerSyncJobConfig(
    private val jobRepository: JobRepository,
    private val task: BrawlerSyncTask,
) {
    companion object {
        const val JOB_NAME = OperationJobNames.BRAWLER_SYNC_JOB
        const val STEP_NAME = "brawlerSyncStep"
    }

    @Bean(JOB_NAME)
    fun brawlerSyncJob(): Job =
        JobBuilder(JOB_NAME, jobRepository)
            .start(brawlerSyncStep())
            .incrementer(RunIdIncrementer())
            .build()

    @Bean(STEP_NAME)
    fun brawlerSyncStep(): Step =
        StepBuilder(STEP_NAME, jobRepository)
            .tasklet(
                Tasklet { _, _ ->
                    task.sync()
                    RepeatStatus.FINISHED
                },
            ).build()
}
