package com.imstargg.batch.operation.job

import com.imstargg.batch.operation.implement.AlertJobNames
import com.imstargg.batch.operation.implement.task.GameVersionAlertTask
import com.imstargg.batch.support.parameter.WindowJobParameter
import org.springframework.batch.core.configuration.annotation.JobScope
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.builder.JobBuilder
import org.springframework.batch.core.job.parameters.DefaultJobParametersValidator
import org.springframework.batch.core.repository.JobRepository
import org.springframework.batch.core.step.Step
import org.springframework.batch.core.step.builder.StepBuilder
import org.springframework.batch.infrastructure.repeat.RepeatStatus
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration

/**
 * 게임 데이터 공개 리포에 새 게임 버전 폴더가 올라오면 알리는 잡. 매일 00:40 UTC(09:40 KST)에 돈다.
 * 방식은 [GameVersionAlertTask] 를 본다.
 *
 * 공식 API 를 부르지 않으므로 `BrawlStarsApiTasklet` 을 쓰지 않는다.
 */
@Configuration
class GameVersionAlertJobConfig(
    private val jobRepository: JobRepository,
    private val gameVersionAlertTask: GameVersionAlertTask,
) {
    companion object {
        const val JOB_NAME = AlertJobNames.GAME_VERSION
        const val STEP_NAME = "gameVersionAlertStep"
        const val WINDOW_PARAMETER_NAME = "gameVersionAlertJobWindowJobParameter"
    }

    @Bean(WINDOW_PARAMETER_NAME)
    @JobScope
    fun windowJobParameter() = WindowJobParameter()

    /**
     * incrementer 를 두지 않는다: 잡에 incrementer 가 있으면 `JobOperator.start` 가 실행 인자를 버리고
     * run.id 만 넘겨, 필수 파라미터 `window` 검증에서 매번 실패한다. 실행 인자가 인스턴스를 정하므로 같은 날의
     * 재시도는 같은 인스턴스이고, 끝난 인스턴스는 다시 돌지 않는다.
     */
    @Bean(JOB_NAME)
    fun gameVersionAlertJob(): Job =
        JobBuilder(JOB_NAME, jobRepository)
            .validator(
                DefaultJobParametersValidator(
                    arrayOf(WindowJobParameter.KEY),
                    arrayOf(),
                ),
            ).start(gameVersionAlertStep())
            .build()

    @Bean(STEP_NAME)
    @JobScope
    fun gameVersionAlertStep(): Step =
        StepBuilder(STEP_NAME, jobRepository)
            .tasklet({ _, _ ->
                gameVersionAlertTask.alert(windowJobParameter().window!!)
                RepeatStatus.FINISHED
            })
            .build()
}
