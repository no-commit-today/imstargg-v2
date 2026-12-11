package com.imstargg.batch.statistics.job.percentile

import com.imstargg.batch.statistics.implement.StatsJobNames
import com.imstargg.batch.statistics.implement.percentile.PlayerPercentileTask
import com.imstargg.batch.statistics.implement.percentile.PlayerPercentileValueSyncer
import org.springframework.batch.core.configuration.annotation.JobScope
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.builder.JobBuilder
import org.springframework.batch.core.job.parameters.InvalidJobParametersException
import org.springframework.batch.core.job.parameters.JobParameters
import org.springframework.batch.core.job.parameters.JobParametersValidator
import org.springframework.batch.core.repository.JobRepository
import org.springframework.batch.core.step.Step
import org.springframework.batch.core.step.builder.StepBuilder
import org.springframework.batch.infrastructure.repeat.RepeatStatus
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.core.env.Environment

/**
 * 플레이어 백분위 잡(`docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.5). 한 시간마다 스냅샷을 백분위 값 테이블로
 * 옮기고, 옮긴 지점을 기준 시각으로 다시 세어 분포의 한 세대를 낸다. 스텝 하나(태스클릿)다.
 *
 * 잡 인자는 셋이고 모두 없어도 된다. `--` 없이 쓴다(`syncFrom=… overwrite=true`).
 * - `syncFrom=<ISO-8601 일시>`: 지점 대신 여기서부터 옮긴다. 지점(없으면 1970-01-01T00:00:00Z)보다 늦으면 시작하지 않는다.
 *   늦은 시작을 받으면 지점과 그 사이의 줄을 건너뛴 채 지점이 나아가기 때문이다.
 * - `overwrite=true`: 받은 시각이 같은 값 줄도 고쳐 쓴다. 지점을 처음으로 되돌려 값 테이블을 다시 만들 때
 *   `syncFrom=1970-01-01T00:00:00Z overwrite=true` 로 쓴다.
 * - `run.id`: 같은 인자로 다시 돌릴 때 실행을 가르는 키다.
 *
 * incrementer 를 달지 않는다(`JobParametersIncrementerGuardTest`). Spring Batch 6 의 `JobOperator.start(job, params)` 는
 * incrementer 가 있으면 넘긴 인자를 버려, 되돌려 옮기는 수동 실행이 인자 없이 평소처럼 돈다. 잡 저장소가 메모리 기반이고
 * 운영은 실행마다 새 프로세스라 incrementer 없이도 매시 돈다.
 * 검증기는 세 키 밖의 키가 있으면 잡을 시작하지 않는다. 키를 잘못 쓰면(`syncform=…`) 인자가 빠진 것과 같아 평소처럼 돌기 때문이다.
 *
 * 스텝에 트랜잭션 매니저를 넘기지 않는다. 옮기기 · 다시 세기 · 쓰기가 저마다 트랜잭션을 열고 닫는다.
 * 수동 실행과 정기 실행은 겹치지 않게 운영 절차로 막는다(CronJob 을 멈춘 뒤 수동 실행). 실패 알림은 `JobFailureAlertListener` 가 보낸다.
 */
@Configuration
class PlayerPercentileJobConfig(
    private val jobRepository: JobRepository,
) {
    companion object {
        const val JOB_NAME = StatsJobNames.PLAYER_PERCENTILE_JOB
        const val STEP_NAME = "playerPercentileStep"
        const val JOB_PARAMETER_NAME = "playerPercentileJobParameter"
        const val RUN_ID_KEY = "run.id"
    }

    @Bean(JOB_PARAMETER_NAME)
    @JobScope
    fun playerPercentileJobParameter() = PlayerPercentileJobParameter()

    @Bean(JOB_NAME)
    fun playerPercentileJob(
        @Qualifier(STEP_NAME) step: Step,
        syncer: PlayerPercentileValueSyncer,
    ): Job =
        JobBuilder(JOB_NAME, jobRepository)
            .validator(jobParametersValidator(syncer))
            .start(step)
            .build()

    private fun jobParametersValidator(syncer: PlayerPercentileValueSyncer): JobParametersValidator {
        val keys = setOf(PlayerPercentileJobParameter.SYNC_FROM_KEY, PlayerPercentileJobParameter.OVERWRITE_KEY, RUN_ID_KEY)
        return JobParametersValidator { parameters ->
            val unknownKeys = parameters.parameters().map { it.name() } - keys
            if (unknownKeys.isNotEmpty()) {
                throw InvalidJobParametersException(
                    "백분위 잡이 받지 않는 인자 키다. 키 이름을 확인해야 한다. unknownKeys=$unknownKeys, keys=$keys",
                )
            }
            try {
                valueOf(parameters, PlayerPercentileJobParameter.OVERWRITE_KEY)?.let { PlayerPercentileJobParameter.parseOverwrite(it) }
                valueOf(parameters, PlayerPercentileJobParameter.SYNC_FROM_KEY)?.let {
                    syncer.validateSyncFrom(PlayerPercentileJobParameter.parseSyncFrom(it))
                }
            } catch (e: IllegalArgumentException) {
                throw InvalidJobParametersException(e.message.orEmpty())
            }
        }
    }

    private fun valueOf(
        parameters: JobParameters,
        key: String,
    ): String? = parameters.getParameter(key)?.value()?.toString()

    /** 인자는 잡 범위의 프록시라 태스클릿 안에서(잡이 도는 동안) 읽는다. */
    @Bean(STEP_NAME)
    fun playerPercentileStep(
        task: PlayerPercentileTask,
        @Qualifier(JOB_PARAMETER_NAME) jobParameter: PlayerPercentileJobParameter,
        environment: Environment,
    ): Step =
        StepBuilder(STEP_NAME, jobRepository)
            .tasklet({ _, _ ->
                requireNoOptionArgs(environment)
                task.execute(syncFrom = jobParameter.syncFromInstant(), overwrite = jobParameter.isOverwrite())
                RepeatStatus.FINISHED
            })
            .build()

    /**
     * 잡 인자를 `--syncFrom=…`·`--overwrite=…` 처럼 옵션으로 주면 잡 인자가 아니라 같은 이름의 속성이 된다.
     * 그렇게 빠지면 되돌려 덮어쓰려던 실행이 평소처럼 돌므로, 옮기기 전에 실패한다.
     */
    private fun requireNoOptionArgs(environment: Environment) {
        listOf(PlayerPercentileJobParameter.SYNC_FROM_KEY, PlayerPercentileJobParameter.OVERWRITE_KEY).forEach { key ->
            require(!environment.containsProperty(key)) {
                "잡 인자를 옵션(--$key=…)으로 주어 잡 인자가 되지 않았다. 앞의 -- 를 빼고 $key=… 로 다시 실행해야 한다. key=$key"
            }
        }
    }
}
