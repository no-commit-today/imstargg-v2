package com.imstargg.batch.operation.job

import com.imstargg.batch.operation.implement.AlertJobNames
import com.imstargg.batch.operation.implement.task.BattleEventRotationAlertTask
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
 * 로테이션에 처음 나온 미등록 이벤트를 매시 알리는 잡. 매시 10분에 돈다. 방식은 [BattleEventRotationAlertTask] 를 본다.
 *
 * 공식 API 를 부르지 않으므로 `BrawlStarsApiTasklet` 을 쓰지 않는다.
 */
@Configuration
class BattleEventRotationAlertJobConfig(
    private val jobRepository: JobRepository,
    private val battleEventRotationAlertTask: BattleEventRotationAlertTask,
) {
    companion object {
        const val JOB_NAME = AlertJobNames.BATTLE_EVENT_ROTATION
        const val STEP_NAME = "battleEventRotationAlertStep"
        const val WINDOW_PARAMETER_NAME = "battleEventRotationAlertJobWindowJobParameter"
    }

    @Bean(WINDOW_PARAMETER_NAME)
    @JobScope
    fun windowJobParameter() = WindowJobParameter()

    /**
     * incrementer 를 두지 않는다: 잡에 incrementer 가 있으면 `JobOperator.start` 가 실행 인자를 버리고
     * run.id 만 넘겨, 필수 파라미터 `window` 검증에서 매번 실패한다. 실행 인자가 인스턴스를 정하므로 같은 시각의
     * 재시도는 같은 인스턴스이고, 끝난 인스턴스는 다시 돌지 않는다.
     */
    @Bean(JOB_NAME)
    fun battleEventRotationAlertJob(): Job =
        JobBuilder(JOB_NAME, jobRepository)
            .validator(
                DefaultJobParametersValidator(
                    arrayOf(WindowJobParameter.KEY),
                    arrayOf(),
                ),
            ).start(battleEventRotationAlertStep())
            .build()

    @Bean(STEP_NAME)
    @JobScope
    fun battleEventRotationAlertStep(): Step =
        StepBuilder(STEP_NAME, jobRepository)
            .tasklet({ _, _ ->
                battleEventRotationAlertTask.alert(windowJobParameter().window!!)
                RepeatStatus.FINISHED
            })
            .build()
}
