package com.imstargg.batch.brawlstars.job

import com.imstargg.batch.brawlstars.implement.BrawlStarsJobNames
import com.imstargg.batch.brawlstars.implement.task.ClubProfileCollectTask
import com.imstargg.batch.brawlstars.implement.task.PlayerProfileCollectTask
import com.imstargg.batch.support.parameter.DateJobParameter
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.builder.JobBuilder
import org.springframework.batch.core.job.parameters.DefaultJobParametersValidator
import org.springframework.batch.core.repository.JobRepository
import org.springframework.batch.core.step.Step
import org.springframework.batch.core.step.builder.StepBuilder
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration

/**
 * 랭킹에 오른 클럽과 플레이어 가운데 저장된 적 없는 것의 프로필을 받아 넣는다. 전적은 받지 않고, 있는 줄은 고치지 않는다.
 *
 * `date` 는 하루의 실행을 가리는 데만 쓰고 대상을 고르는 데 쓰지 않는다. 매번 없는 대상만 고르므로 중간에 끝나도 다음 실행이
 * 이어받는다.
 *
 * 스텝에 트랜잭션 매니저를 넘기지 않는 까닭은 [RankingCollectJobConfig] 와 같다. 대상 하나가 한 트랜잭션이다.
 */
@Configuration
class RankingProfileCollectJobConfig(
    private val jobRepository: JobRepository,
    private val clubProfileCollectTask: ClubProfileCollectTask,
    private val playerProfileCollectTask: PlayerProfileCollectTask,
) {
    companion object {
        const val JOB_NAME = "rankingProfileCollectJob"
        private const val CLUB_STEP_NAME = BrawlStarsJobNames.CLUB_PROFILE_COLLECT_STEP
        private const val PLAYER_STEP_NAME = BrawlStarsJobNames.PLAYER_PROFILE_COLLECT_STEP
    }

    @Bean(JOB_NAME)
    fun rankingProfileCollectJob(): Job =
        JobBuilder(JOB_NAME, jobRepository)
            .validator(
                DefaultJobParametersValidator(
                    arrayOf(DateJobParameter.KEY),
                    arrayOf(),
                ),
            ).start(clubProfileCollectStep())
            .next(playerProfileCollectStep())
            .build()

    @Bean(CLUB_STEP_NAME)
    fun clubProfileCollectStep(): Step =
        StepBuilder(CLUB_STEP_NAME, jobRepository)
            .tasklet(
                BrawlStarsApiTasklet(CLUB_STEP_NAME) {
                    clubProfileCollectTask.collect()
                },
            ).build()

    @Bean(PLAYER_STEP_NAME)
    fun playerProfileCollectStep(): Step =
        StepBuilder(PLAYER_STEP_NAME, jobRepository)
            .tasklet(
                BrawlStarsApiTasklet(PLAYER_STEP_NAME) {
                    playerProfileCollectTask.collect()
                },
            ).build()
}
