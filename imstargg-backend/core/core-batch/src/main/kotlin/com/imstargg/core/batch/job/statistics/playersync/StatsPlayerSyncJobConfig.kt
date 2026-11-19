package com.imstargg.core.batch.job.statistics.playersync

import com.imstargg.core.batch.job.statistics.StatsBattleAssembler
import com.imstargg.core.batch.support.parameter.DateJobParameter
import com.imstargg.core.batch.support.querydsl.KeysetItemReader
import com.imstargg.infrastructure.db.core.statistics.battle.QStatsRankBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.QStatsResultBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.StatsRankBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.StatsResultBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.repository.StatsPlayerJpaRepository
import jakarta.persistence.EntityManagerFactory
import org.springframework.batch.core.configuration.annotation.JobScope
import org.springframework.batch.core.configuration.annotation.StepScope
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.builder.JobBuilder
import org.springframework.batch.core.job.parameters.DefaultJobParametersValidator
import org.springframework.batch.core.job.parameters.RunIdIncrementer
import org.springframework.batch.core.repository.JobRepository
import org.springframework.batch.core.step.Step
import org.springframework.batch.core.step.builder.ChunkOrientedStepBuilder
import org.springframework.batch.core.step.builder.StepBuilder
import org.springframework.batch.infrastructure.repeat.RepeatStatus
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.transaction.PlatformTransactionManager

@Configuration
class StatsPlayerSyncJobConfig(
    private val jobRepository: JobRepository,
    private val txManager: PlatformTransactionManager,
    private val entityManagerFactory: EntityManagerFactory,
    private val statsPlayerJpaRepository: StatsPlayerJpaRepository,
    private val statsPlayerSyncFromRankingTask: StatsPlayerSyncFromRankingTask,
    private val assembler: StatsBattleAssembler,
) {
    companion object {
        const val JOB_NAME = "statsPlayerSyncJob"
        const val RANKING_JOB_NAME = "statsPlayerSyncFromRankingJob"
        const val DATE_PARAMETER_NAME = "statsPlayerSyncJobDateJobParameter"
        const val RANKING_STEP_NAME = "statsPlayerSyncFromRankingStep"
        const val RANK_BATTLE_STEP_NAME = "statsPlayerSyncFromRankBattleStep"
        const val RESULT_BATTLE_STEP_NAME = "statsPlayerSyncFromResultBattleStep"
        private const val CHUNK_SIZE = 1000
    }

    @Bean(DATE_PARAMETER_NAME)
    @JobScope
    fun dateJobParameter() = DateJobParameter()

    @Bean(JOB_NAME)
    fun statsPlayerSyncJob(): Job =
        JobBuilder(JOB_NAME, jobRepository)
            .validator(
                DefaultJobParametersValidator(
                    arrayOf(DateJobParameter.KEY),
                    arrayOf(),
                ),
            ).start(statsPlayerSyncFromRankBattleStep())
            .next(statsPlayerSyncFromResultBattleStep())
            .build()

    @Bean(RANKING_JOB_NAME)
    fun statsPlayerSyncFromRankingJob(): Job =
        JobBuilder(RANKING_JOB_NAME, jobRepository)
            .incrementer(RunIdIncrementer())
            .start(statsPlayerSyncFromRankingStep())
            .build()

    @Bean(RANKING_STEP_NAME)
    fun statsPlayerSyncFromRankingStep(): Step =
        StepBuilder(RANKING_STEP_NAME, jobRepository)
            .tasklet({ _, _ ->
                statsPlayerSyncFromRankingTask.sync()
                RepeatStatus.FINISHED
            })
            .build()

    @Bean(RANK_BATTLE_STEP_NAME)
    @JobScope
    fun statsPlayerSyncFromRankBattleStep(): Step =
        ChunkOrientedStepBuilder<StatsRankBattleEntity, StatsRankBattleEntity>(
            RANK_BATTLE_STEP_NAME,
            jobRepository,
            CHUNK_SIZE,
        ).transactionManager(txManager)
            .reader(statsRankBattleReader())
            .writer(statsRankBattlePlayerSyncJobItemWriter())
            .build()

    @Bean(RESULT_BATTLE_STEP_NAME)
    @JobScope
    fun statsPlayerSyncFromResultBattleStep(): Step =
        ChunkOrientedStepBuilder<StatsResultBattleEntity, StatsResultBattleEntity>(
            RESULT_BATTLE_STEP_NAME,
            jobRepository,
            CHUNK_SIZE,
        ).transactionManager(txManager)
            .reader(statsResultBattleReader())
            .writer(statsResultBattlePlayerSyncJobItemWriter())
            .build()

    @Bean
    @StepScope
    fun statsRankBattleReader(): KeysetItemReader<StatsRankBattleEntity> {
        val rankBattle = QStatsRankBattleEntity.statsRankBattleEntity
        return KeysetItemReader(
            name = "statsPlayerSyncRankBattleReader",
            entityManagerFactory = entityManagerFactory,
            pageSize = CHUNK_SIZE.toLong(),
            idPath = rankBattle.id,
            idOf = { it.id!! },
        ) { queryFactory ->
            queryFactory
                .selectFrom(rankBattle)
                .where(rankBattle.battleDate.eq(dateJobParameter().date))
        }
    }

    @Bean
    @StepScope
    fun statsResultBattleReader(): KeysetItemReader<StatsResultBattleEntity> {
        val resultBattle = QStatsResultBattleEntity.statsResultBattleEntity
        return KeysetItemReader(
            name = "statsPlayerSyncResultBattleReader",
            entityManagerFactory = entityManagerFactory,
            pageSize = CHUNK_SIZE.toLong(),
            idPath = resultBattle.id,
            idOf = { it.id!! },
        ) { queryFactory ->
            queryFactory
                .selectFrom(resultBattle)
                .where(resultBattle.battleDate.eq(dateJobParameter().date))
        }
    }

    /** 헤더 묶음마다 팀원을 한 번에 조립해 태그를 모은다. 문서로 저장된 전투와 팀원 행으로 저장된 전투가 섞여도 된다. */
    @Bean
    @StepScope
    fun statsRankBattlePlayerSyncJobItemWriter() =
        StatsPlayerSyncJobItemWriter<StatsRankBattleEntity>(statsPlayerJpaRepository, assembler::assembleRank)

    @Bean
    @StepScope
    fun statsResultBattlePlayerSyncJobItemWriter() =
        StatsPlayerSyncJobItemWriter<StatsResultBattleEntity>(statsPlayerJpaRepository, assembler::assembleResult)
}
