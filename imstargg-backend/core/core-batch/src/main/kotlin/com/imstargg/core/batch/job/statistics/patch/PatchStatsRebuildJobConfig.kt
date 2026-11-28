package com.imstargg.core.batch.job.statistics.patch

import com.imstargg.core.enums.StatsType
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import jakarta.persistence.EntityManager
import org.springframework.batch.core.configuration.annotation.JobScope
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.builder.JobBuilder
import org.springframework.batch.core.job.parameters.DefaultJobParametersValidator
import org.springframework.batch.core.repository.JobRepository
import org.springframework.batch.core.step.Step
import org.springframework.batch.core.step.builder.StepBuilder
import org.springframework.batch.infrastructure.repeat.RepeatStatus
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import java.time.LocalDate

private val log = KotlinLogging.logger {}

/**
 * 패치 통계 재집계 잡. 한 패치의 통계를 원본에서 처음부터 다시 집계해 바꾼다. 스텝 하나가 유형을 차례로 돈다.
 *
 * 실행 예: `--job.name=patchStatsRebuildJob patchDate=2026-11-11 statsType=BRAWLER_TRIO_BATTLE_RESULT`.
 * `patchDate` 는 필수다(어느 패치를 바꿀지는 사람이 고른다). `statsType` 을 빼면 [StatsType] 의 선언 순서대로 다섯 유형을 한다.
 * 한 유형이 실패하면 잡이 그 자리에서 실패하고, 이미 바꾼 유형은 바뀐 채로 남는다(유형마다 따로 성립한다).
 * `statsType` 을 주면 그 유형 하나만 하므로, 실패한 유형과 그 뒤 유형을 하나씩 주어 돌리거나 `statsType` 없이 다시 돌린다.
 *
 * CronJob 으로 넣지 않는다. 돌릴 일은 집계 규칙을 바꾼 배포 뒤에만 생기고, 어느 패치를 바꿀지는 사람이 고른다
 * (규칙 버전으로 자동 실행하는 안은 고르지 않았다). 지금의 수동 배치처럼 운영 프로필로 잡 이름과 인자를 주고 돌린다.
 * 다섯 유형이면 몇 시간이 걸리고, 바꾸는 순간과 겹친 평소 잡의 실행이 한 번 실패할 수 있다.
 *
 * 집계 규칙을 바꾸는 배포의 순서:
 * 1. 새 집계 코드를 담은 core-batch 를 배포한다. 수집 조건을 넓히는 변경이면 core-batch 가 core-worker 보다 먼저다.
 * 2. 곧바로 이 잡을 돌린다. 원본이 남은 패치마다, 다섯 유형 모두다. 1 과 2 사이에는 옛 규칙과 새 규칙의 줄이 섞여 있어,
 *    그 사이 패치가 등록되면 범위 맞추기의 빼기가 실패할 수 있다. 그래서 미루지 않는다.
 * 3. 끝난 것을 로그와 통계로 확인한 뒤 화면(프론트) 변경을 낸다.
 *
 * incrementer 를 달지 않는다. 필수 인자가 있는 잡에 incrementer 가 있으면 `JobOperator.start` 가 넘긴 인자를 버린다
 * (`JobParametersIncrementerGuardTest`). 잡 저장소가 메모리 기반이고 운영은 실행마다 새 프로세스라 같은 인자로 다시 돌릴 수 있다.
 * 검증기의 선택 키 목록을 비워 두어 `run.id` 같은 다른 키가 거절되지 않게 한다.
 *
 * 스텝에 트랜잭션 매니저를 넘기지 않는다. 쓰기는 [PatchStatsWriter] 가 저장마다 자기 트랜잭션을 연다.
 * 그래도 스텝 안에서는 영속성 컨텍스트가 스텝 내내 살아 있어, 체크포인트를 다시 읽을 때의 새 값은
 * [PatchStatsRebuildTask] 가 읽기 앞에서 영속성 컨텍스트를 비워 얻는다. 실패 알림은 `JobFailureAlertListener` 가 보낸다.
 */
@Configuration
class PatchStatsRebuildJobConfig(
    private val jobRepository: JobRepository,
) {
    companion object {
        const val JOB_NAME = "patchStatsRebuildJob"
        const val STEP_NAME = "patchStatsRebuildStep"
        const val JOB_PARAMETER_NAME = "patchStatsRebuildJobParameter"
    }

    @Bean(JOB_PARAMETER_NAME)
    @JobScope
    fun patchStatsRebuildJobParameter() = PatchStatsRebuildJobParameter()

    @Bean
    fun patchStatsRebuildTask(
        patchJpaRepository: BrawlStarsPatchJpaRepository,
        checkpointJpaRepository: StatsCheckpointJpaRepository,
        entityManager: EntityManager,
        writer: PatchStatsWriter,
    ): PatchStatsRebuildTask =
        PatchStatsRebuildTask(
            patchJpaRepository = patchJpaRepository,
            checkpointJpaRepository = checkpointJpaRepository,
            entityManager = entityManager,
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
            .validator(
                DefaultJobParametersValidator(
                    arrayOf(PatchStatsRebuildJobParameter.PATCH_DATE_KEY),
                    arrayOf(),
                ),
            ).start(step)
            .build()

    /** 인자는 잡 범위의 프록시라 태스클릿 안에서(잡이 도는 동안) 읽는다. */
    @Bean(STEP_NAME)
    fun patchStatsRebuildStep(
        task: PatchStatsRebuildTask,
        aggregations: PatchStatsAggregations,
        @Qualifier(JOB_PARAMETER_NAME) jobParameter: PatchStatsRebuildJobParameter,
    ): Step =
        StepBuilder(STEP_NAME, jobRepository)
            .tasklet({ _, _ ->
                rebuild(
                    task = task,
                    aggregations = aggregations,
                    patchDate = requireNotNull(jobParameter.patchDate) { "patchDate 가 없다." },
                    statsTypes = jobParameter.statsTypes(),
                )
                RepeatStatus.FINISHED
            })
            .build()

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
                }
            log.info {
                "패치 통계 재집계 잡의 유형 하나를 마쳤다(${if (swapped) "바꿈" else "건너뜀"}). " +
                    "statsType=$statsType, patchDate=$patchDate, statsTypes=$statsTypes"
            }
        }
    }
}
