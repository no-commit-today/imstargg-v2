package com.imstargg.batch.statistics.job.patch

import com.imstargg.batch.statistics.domain.BattleStatsConstants
import com.imstargg.batch.statistics.domain.patch.PatchStatsConstants
import com.imstargg.batch.statistics.implement.StatsBattleAssembler
import com.imstargg.batch.statistics.implement.patch.PatchStatsRangeAligner
import com.imstargg.batch.statistics.implement.patch.PatchStatsTask
import com.imstargg.batch.statistics.implement.patch.PatchStatsWriter
import com.imstargg.batch.statistics.implement.patch.StatsRankBattleReader
import com.imstargg.batch.statistics.implement.patch.StatsResultBattleReader
import com.imstargg.batch.support.alert.AlertManager
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import jakarta.persistence.EntityManager
import jakarta.persistence.EntityManagerFactory
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.builder.JobBuilder
import org.springframework.batch.core.job.parameters.RunIdIncrementer
import org.springframework.batch.core.repository.JobRepository
import org.springframework.batch.core.step.Step
import org.springframework.batch.core.step.builder.StepBuilder
import org.springframework.batch.infrastructure.repeat.RepeatStatus
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import java.time.Clock

/**
 * 패치 기준 통계 잡. 통계 유형마다 잡 하나와 스텝 하나다.
 *
 * 잡 저장소가 메모리 기반이라 운영(실행마다 새 프로세스)에서는 `RunIdIncrementer` 없이도 돈다.
 * 한 JVM 에서 같은 잡을 두 번 돌릴 때(테스트, 잡 저장소를 DB 로 바꾸는 날) 두 번째 실행이 거부되지 않게 달아 둔다.
 * 무엇을 읽을지는 체크포인트와 패치 목록이 정한다. 스텝에 트랜잭션 매니저를 넘기지 않는다.
 * 읽기는 트랜잭션 밖에서 하고, 쓰기는 `PatchStatsWriter` 가 저장마다 자기 트랜잭션을 연다. 트랜잭션 밖이어도 영속성 컨텍스트는
 * 스텝 내내 살아 있어, [PatchStatsTask] 가 체크포인트 줄을 읽기 앞에서 비운다.
 * 실패 알림은 `JobFailureAlertListener` 가 보낸다. 봇 감시의 실패는 [PatchStatsTask] 가 로그로만 남긴다.
 */
@Configuration
class PatchStatsJobConfig(
    private val jobRepository: JobRepository,
) {
    companion object {
        const val BRAWLER_BATTLE_RESULT_JOB_NAME = "brawlerBattleResultPatchStatsJob"
        const val BRAWLER_BATTLE_RESULT_STEP_NAME = "brawlerBattleResultPatchStatsStep"
        const val BRAWLER_BATTLE_RANK_JOB_NAME = "brawlerBattleRankPatchStatsJob"
        const val BRAWLER_BATTLE_RANK_STEP_NAME = "brawlerBattleRankPatchStatsStep"
        const val BRAWLER_ENEMY_BATTLE_RESULT_JOB_NAME = "brawlerEnemyBattleResultPatchStatsJob"
        const val BRAWLER_ENEMY_BATTLE_RESULT_STEP_NAME = "brawlerEnemyBattleResultPatchStatsStep"
        const val BRAWLER_PAIR_BATTLE_RESULT_JOB_NAME = "brawlerPairBattleResultPatchStatsJob"
        const val BRAWLER_PAIR_BATTLE_RESULT_STEP_NAME = "brawlerPairBattleResultPatchStatsStep"
        const val BRAWLER_TRIO_BATTLE_RESULT_JOB_NAME = "brawlerTrioBattleResultPatchStatsJob"
        const val BRAWLER_TRIO_BATTLE_RESULT_STEP_NAME = "brawlerTrioBattleResultPatchStatsStep"
        const val BRAWLER_BATTLE_BAN_JOB_NAME = "brawlerBattleBanPatchStatsJob"
        const val BRAWLER_BATTLE_BAN_STEP_NAME = "brawlerBattleBanPatchStatsStep"
    }

    @Bean
    fun patchStatsResultBattleReader(
        entityManagerFactory: EntityManagerFactory,
        assembler: StatsBattleAssembler,
    ): StatsResultBattleReader =
        StatsResultBattleReader(
            entityManagerFactory = entityManagerFactory,
            pageSize = BattleStatsConstants.READ_PAGE_SIZE,
            assembler = assembler,
        )

    @Bean
    fun patchStatsRankBattleReader(
        entityManagerFactory: EntityManagerFactory,
        assembler: StatsBattleAssembler,
    ): StatsRankBattleReader =
        StatsRankBattleReader(
            entityManagerFactory = entityManagerFactory,
            pageSize = BattleStatsConstants.READ_PAGE_SIZE,
            assembler = assembler,
        )

    @Bean
    fun patchStatsAggregations(
        patchStatsResultBattleReader: StatsResultBattleReader,
        patchStatsRankBattleReader: StatsRankBattleReader,
    ): PatchStatsAggregations =
        PatchStatsAggregations(
            resultBattleReader = patchStatsResultBattleReader,
            rankBattleReader = patchStatsRankBattleReader,
        )

    @Bean
    fun patchStatsTask(
        patchJpaRepository: BrawlStarsPatchJpaRepository,
        checkpointJpaRepository: StatsCheckpointJpaRepository,
        entityManager: EntityManager,
        writer: PatchStatsWriter,
        rangeAligner: PatchStatsRangeAligner,
        alertManager: AlertManager,
        clock: Clock,
    ): PatchStatsTask =
        PatchStatsTask(
            patchJpaRepository = patchJpaRepository,
            checkpointJpaRepository = checkpointJpaRepository,
            entityManager = entityManager,
            writer = writer,
            rangeAligner = rangeAligner,
            alertManager = alertManager,
            clock = clock,
            checkpointBattleCount = PatchStatsConstants.CHECKPOINT_BATTLE_COUNT,
        )

    @Bean(BRAWLER_BATTLE_RESULT_JOB_NAME)
    fun brawlerBattleResultPatchStatsJob(
        @Qualifier(BRAWLER_BATTLE_RESULT_STEP_NAME) step: Step,
    ): Job = job(BRAWLER_BATTLE_RESULT_JOB_NAME, step)

    @Bean(BRAWLER_BATTLE_RESULT_STEP_NAME)
    fun brawlerBattleResultPatchStatsStep(
        task: PatchStatsTask,
        aggregations: PatchStatsAggregations,
    ): Step = step(BRAWLER_BATTLE_RESULT_STEP_NAME) { task.execute(aggregations.brawlerBattleResult) }

    @Bean(BRAWLER_BATTLE_RANK_JOB_NAME)
    fun brawlerBattleRankPatchStatsJob(
        @Qualifier(BRAWLER_BATTLE_RANK_STEP_NAME) step: Step,
    ): Job = job(BRAWLER_BATTLE_RANK_JOB_NAME, step)

    @Bean(BRAWLER_BATTLE_RANK_STEP_NAME)
    fun brawlerBattleRankPatchStatsStep(
        task: PatchStatsTask,
        aggregations: PatchStatsAggregations,
    ): Step = step(BRAWLER_BATTLE_RANK_STEP_NAME) { task.execute(aggregations.brawlerBattleRank) }

    @Bean(BRAWLER_ENEMY_BATTLE_RESULT_JOB_NAME)
    fun brawlerEnemyBattleResultPatchStatsJob(
        @Qualifier(BRAWLER_ENEMY_BATTLE_RESULT_STEP_NAME) step: Step,
    ): Job = job(BRAWLER_ENEMY_BATTLE_RESULT_JOB_NAME, step)

    @Bean(BRAWLER_ENEMY_BATTLE_RESULT_STEP_NAME)
    fun brawlerEnemyBattleResultPatchStatsStep(
        task: PatchStatsTask,
        aggregations: PatchStatsAggregations,
    ): Step = step(BRAWLER_ENEMY_BATTLE_RESULT_STEP_NAME) { task.execute(aggregations.brawlerEnemyBattleResult) }

    @Bean(BRAWLER_PAIR_BATTLE_RESULT_JOB_NAME)
    fun brawlerPairBattleResultPatchStatsJob(
        @Qualifier(BRAWLER_PAIR_BATTLE_RESULT_STEP_NAME) step: Step,
    ): Job = job(BRAWLER_PAIR_BATTLE_RESULT_JOB_NAME, step)

    @Bean(BRAWLER_PAIR_BATTLE_RESULT_STEP_NAME)
    fun brawlerPairBattleResultPatchStatsStep(
        task: PatchStatsTask,
        aggregations: PatchStatsAggregations,
    ): Step = step(BRAWLER_PAIR_BATTLE_RESULT_STEP_NAME) { task.execute(aggregations.brawlerPairBattleResult) }

    @Bean(BRAWLER_TRIO_BATTLE_RESULT_JOB_NAME)
    fun brawlerTrioBattleResultPatchStatsJob(
        @Qualifier(BRAWLER_TRIO_BATTLE_RESULT_STEP_NAME) step: Step,
    ): Job = job(BRAWLER_TRIO_BATTLE_RESULT_JOB_NAME, step)

    @Bean(BRAWLER_TRIO_BATTLE_RESULT_STEP_NAME)
    fun brawlerTrioBattleResultPatchStatsStep(
        task: PatchStatsTask,
        aggregations: PatchStatsAggregations,
    ): Step = step(BRAWLER_TRIO_BATTLE_RESULT_STEP_NAME) { task.execute(aggregations.brawlerTrioBattleResult) }

    @Bean(BRAWLER_BATTLE_BAN_JOB_NAME)
    fun brawlerBattleBanPatchStatsJob(
        @Qualifier(BRAWLER_BATTLE_BAN_STEP_NAME) step: Step,
    ): Job = job(BRAWLER_BATTLE_BAN_JOB_NAME, step)

    @Bean(BRAWLER_BATTLE_BAN_STEP_NAME)
    fun brawlerBattleBanPatchStatsStep(
        task: PatchStatsTask,
        aggregations: PatchStatsAggregations,
    ): Step = step(BRAWLER_BATTLE_BAN_STEP_NAME) { task.execute(aggregations.brawlerBattleBan) }

    private fun job(
        jobName: String,
        step: Step,
    ): Job =
        JobBuilder(jobName, jobRepository)
            .start(step)
            .incrementer(RunIdIncrementer())
            .build()

    private fun step(
        stepName: String,
        execute: () -> Unit,
    ): Step =
        StepBuilder(stepName, jobRepository)
            .tasklet({ _, _ ->
                execute()
                RepeatStatus.FINISHED
            })
            .build()
}
