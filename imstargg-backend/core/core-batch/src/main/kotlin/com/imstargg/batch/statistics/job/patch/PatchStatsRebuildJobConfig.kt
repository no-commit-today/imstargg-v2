package com.imstargg.batch.statistics.job.patch

import com.imstargg.batch.statistics.domain.patch.PatchStatsConstants
import com.imstargg.batch.statistics.implement.patch.PatchStatsRebuildTask
import com.imstargg.batch.statistics.implement.patch.PatchStatsWriter
import com.imstargg.core.enums.StatsType
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.batch.core.configuration.annotation.JobScope
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.builder.JobBuilder
import org.springframework.batch.core.job.parameters.DefaultJobParametersValidator
import org.springframework.batch.core.job.parameters.InvalidJobParametersException
import org.springframework.batch.core.job.parameters.JobParametersValidator
import org.springframework.batch.core.repository.JobRepository
import org.springframework.batch.core.step.Step
import org.springframework.batch.core.step.builder.StepBuilder
import org.springframework.batch.infrastructure.repeat.RepeatStatus
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.core.env.Environment
import org.springframework.transaction.PlatformTransactionManager
import java.time.LocalDate

private val log = KotlinLogging.logger {}

/**
 * 패치 통계 재집계 잡. 한 패치의 통계를 원본에서 처음부터 다시 집계해 바꾼다. 스텝 하나가 유형을 차례로 돈다.
 *
 * 실행 예: `--job.name=patchStatsRebuildJob patchDate=2026-11-11 statsType=BRAWLER_TRIO_BATTLE_RESULT`.
 * 잡 인자는 `--` 없이 쓴다(`patchDate=… statsType=…`). `--statsType=…` 는 잡 인자가 아니라 애플리케이션 속성이 된다
 * (Boot 의 잡 러너는 옵션이 아닌 인자만 잡 인자로 쓴다). 그러면 `statsType` 이 조용히 빠져 여섯 유형을 돌므로,
 * 스텝은 시작할 때 환경에 `patchDate`·`statsType` 속성이 있으면 실패한다.
 * `patchDate` 는 필수다(어느 패치를 바꿀지는 사람이 고른다). `statsType` 을 빼면 [StatsType] 의 선언 순서대로 여섯 유형을 한다.
 * 유형을 주지 않으면 밴 유형도 돈다. 호환 릴리스 이전의 core-api 가 떠 있으면 돌리지 않는다.
 * 한 유형이 실패하면 잡이 그 자리에서 실패하고, 이미 바꾼 유형은 바뀐 채로 남는다(유형마다 따로 성립한다).
 * `statsType` 을 주면 그 유형 하나만 하므로, 실패한 유형과 그 뒤 유형을 하나씩 주어 돌리거나 `statsType` 없이 다시 돌린다.
 *
 * CronJob 으로 넣지 않는다. 돌릴 일은 집계 규칙을 바꾼 배포 뒤에만 생기고, 어느 패치를 바꿀지는 사람이 고른다
 * (규칙 버전으로 자동 실행하는 안은 고르지 않았다). 지금의 수동 배치처럼 운영 프로필로 잡 이름과 인자를 주고 돌린다.
 * 여섯 유형이면 몇 시간이 걸리고, 바꾸는 순간과 겹친 평소 잡의 실행이 한 번 실패할 수 있다.
 *
 * 집계 규칙을 바꾸는 배포의 순서(전투 날짜로 갈라 이미 쌓인 전투의 규칙을 바꾸지 않는 변경은 다시 채우지 않는다. 쇼다운 전 슬롯 집계가 그 경우다):
 * 1. 새 집계 코드를 담은 core-batch 를 배포한다. 수집 조건을 넓히는 변경이면 core-batch 가 core-worker 보다 먼저다.
 * 2. 곧바로 이 잡을 돌린다. 원본이 남은 패치마다, 바뀐 규칙을 쓰는 유형을 준다. 봇 판정 규칙처럼 다섯 유형이 함께 쓰는 규칙이면
 *    다섯 유형, 밴 집계 규칙이면 밴 유형만이다. 1 과 2 사이에는 옛 규칙과 새 규칙의 줄이 섞여 있어,
 *    그 사이 패치가 등록되면 범위 맞추기의 빼기가 실패할 수 있다. 그래서 미루지 않는다.
 * 3. 끝난 것을 로그와 통계로 확인한 뒤 화면(프론트) 변경을 낸다.
 *
 * 이 잡은 운영에 있는 평소 패치 통계 CronJob 모두가 이 버전 이후의 이미지로 돈 뒤에만 돌린다(옛 이미지로 돌던 실행도 끝나 있어야 한다).
 * 옛 이미지의 평소 잡은 임시 체크포인트를 지워진 패치로 보고 임시 줄을 지운다.
 *
 * incrementer 를 달지 않는다(`JobParametersIncrementerGuardTest`). 잡 저장소가 메모리 기반이고 운영은 실행마다 새 프로세스라 같은 인자로 다시 돌릴 수 있다.
 * 검증기는 `patchDate`·`statsType`·`run.id` 밖의 키가 있으면 잡을 시작하지 않는다. 키를 잘못 쓰면(`statType=…`)
 * `statsType` 이 빠진 것과 같아 한 유형 대신 여섯 유형을 돌기 때문이다. Spring Batch 6 의 [DefaultJobParametersValidator] 는
 * 선택 키 목록 밖의 키를 경고 로그로만 남기므로, 필수 키는 그것으로 보고 모르는 키는 따로 거절한다.
 * `run.id` 는 Spring Batch 의 실행 구분 키로, 같은 인자로 다시 돌릴 때 붙일 수 있게 받는다.
 *
 * 스텝에 트랜잭션 매니저를 넘기지 않는다. 넘기면 몇 시간 쌓는 동안 트랜잭션 하나가 연결을 쥔다. 쓰기는 [PatchStatsWriter] 가
 * 저장마다, 패치·체크포인트 읽기는 [PatchStatsRebuildTask] 가 읽을 때마다 자기 트랜잭션을 열고 닫는다. 그래서 쌓는 동안 쉬며 쥐는 연결이
 * 없어 운영 DB 의 `idle_session_timeout` 을 끄지 않고 돌린다. 실패 알림은 `JobFailureAlertListener` 가 보낸다.
 */
@Configuration
class PatchStatsRebuildJobConfig(
    private val jobRepository: JobRepository,
) {
    companion object {
        const val JOB_NAME = "patchStatsRebuildJob"
        const val STEP_NAME = "patchStatsRebuildStep"
        const val JOB_PARAMETER_NAME = "patchStatsRebuildJobParameter"
        const val RUN_ID_KEY = "run.id"
    }

    @Bean(JOB_PARAMETER_NAME)
    @JobScope
    fun patchStatsRebuildJobParameter() = PatchStatsRebuildJobParameter()

    @Bean
    fun patchStatsRebuildTask(
        patchJpaRepository: BrawlStarsPatchJpaRepository,
        checkpointJpaRepository: StatsCheckpointJpaRepository,
        txManager: PlatformTransactionManager,
        writer: PatchStatsWriter,
    ): PatchStatsRebuildTask =
        PatchStatsRebuildTask(
            patchJpaRepository = patchJpaRepository,
            checkpointJpaRepository = checkpointJpaRepository,
            txManager = txManager,
            writer = writer,
            checkpointBattleCount = PatchStatsConstants.CHECKPOINT_BATTLE_COUNT,
            swapAttemptCountCap = PatchStatsConstants.SWAP_ATTEMPT_COUNT_CAP,
            swapAttemptInterval = PatchStatsConstants.SWAP_ATTEMPT_INTERVAL,
        )

    @Bean(JOB_NAME)
    fun patchStatsRebuildJob(
        @Qualifier(STEP_NAME) step: Step,
    ): Job =
        JobBuilder(JOB_NAME, jobRepository)
            .validator(jobParametersValidator())
            .start(step)
            .build()

    private fun jobParametersValidator(): JobParametersValidator {
        val requiredKeys = arrayOf(PatchStatsRebuildJobParameter.PATCH_DATE_KEY)
        val optionalKeys = arrayOf(PatchStatsRebuildJobParameter.STATS_TYPE_KEY, RUN_ID_KEY)
        val defaultValidator = DefaultJobParametersValidator(requiredKeys, optionalKeys)
        return JobParametersValidator { parameters ->
            defaultValidator.validate(parameters)
            val unknownKeys = parameters.parameters().map { it.name() } - (requiredKeys + optionalKeys).toSet()
            if (unknownKeys.isNotEmpty()) {
                throw InvalidJobParametersException(
                    "재집계 잡이 받지 않는 인자 키다. 키 이름을 확인해야 한다. unknownKeys=$unknownKeys, " +
                        "requiredKeys=${requiredKeys.toList()}, optionalKeys=${optionalKeys.toList()}",
                )
            }
        }
    }

    /** 인자는 잡 범위의 프록시라 태스클릿 안에서(잡이 도는 동안) 읽는다. */
    @Bean(STEP_NAME)
    fun patchStatsRebuildStep(
        task: PatchStatsRebuildTask,
        aggregations: PatchStatsAggregations,
        @Qualifier(JOB_PARAMETER_NAME) jobParameter: PatchStatsRebuildJobParameter,
        environment: Environment,
    ): Step =
        StepBuilder(STEP_NAME, jobRepository)
            .tasklet({ _, _ ->
                requireNoOptionArgs(environment)
                val patchDate = requireNotNull(jobParameter.patchDate) { "patchDate 가 없다." }
                val statsTypes = jobParameter.statsTypes()
                log.info { "패치 통계 재집계 잡을 시작한다. patchDate=$patchDate, statsTypes=$statsTypes" }
                rebuild(
                    task = task,
                    aggregations = aggregations,
                    patchDate = patchDate,
                    statsTypes = statsTypes,
                )
                RepeatStatus.FINISHED
            })
            .build()

    /**
     * 잡 인자를 `--patchDate=…`·`--statsType=…` 처럼 옵션으로 주면 잡 인자가 아니라 같은 이름의 속성이 된다.
     * `statsType` 이 그렇게 빠지면 한 유형 대신 여섯 유형을 돌므로, 어느 유형도 재집계하기 전에 실패한다.
     */
    private fun requireNoOptionArgs(environment: Environment) {
        listOf(PatchStatsRebuildJobParameter.PATCH_DATE_KEY, PatchStatsRebuildJobParameter.STATS_TYPE_KEY).forEach { key ->
            require(!environment.containsProperty(key)) {
                "잡 인자를 옵션(--$key=…)으로 주어 잡 인자가 되지 않았다. 앞의 -- 를 빼고 $key=… 로 다시 실행해야 한다. key=$key"
            }
        }
    }

    /** `when` 은 [StatsType] 을 빠짐없이 다룬다. 유형이 늘면 여기서 컴파일이 걸린다. */
    private fun rebuild(
        task: PatchStatsRebuildTask,
        aggregations: PatchStatsAggregations,
        patchDate: LocalDate,
        statsTypes: List<StatsType>,
    ) {
        statsTypes.forEach { statsType ->
            val swapped =
                when (statsType) {
                    StatsType.BRAWLER_BATTLE_RESULT -> task.execute(aggregations.brawlerBattleResult, patchDate)
                    StatsType.BRAWLER_BATTLE_RANK -> task.execute(aggregations.brawlerBattleRank, patchDate)
                    StatsType.BRAWLER_ENEMY_BATTLE_RESULT -> task.execute(aggregations.brawlerEnemyBattleResult, patchDate)
                    StatsType.BRAWLER_PAIR_BATTLE_RESULT -> task.execute(aggregations.brawlerPairBattleResult, patchDate)
                    StatsType.BRAWLER_TRIO_BATTLE_RESULT -> task.execute(aggregations.brawlerTrioBattleResult, patchDate)
                    StatsType.BRAWLER_BATTLE_BAN -> task.execute(aggregations.brawlerBattleBan, patchDate)
                }
            log.info {
                "패치 통계 재집계 잡의 유형 하나를 마쳤다(${if (swapped) "바꿈" else "건너뜀"}). " +
                    "statsType=$statsType, patchDate=$patchDate"
            }
        }
    }
}
