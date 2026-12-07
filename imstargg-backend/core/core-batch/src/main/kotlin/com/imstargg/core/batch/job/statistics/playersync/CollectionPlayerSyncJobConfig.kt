package com.imstargg.core.batch.job.statistics.playersync

import com.imstargg.core.batch.job.statistics.StatsBattleAssembler
import com.imstargg.core.batch.support.parameter.DateJobParameter
import com.imstargg.core.batch.support.querydsl.KeysetItemReader
import com.imstargg.infrastructure.db.core.brawlstars.collection.QStatsRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QStatsResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.StatsRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.StatsResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import jakarta.persistence.EntityManagerFactory
import org.springframework.batch.core.configuration.annotation.JobScope
import org.springframework.batch.core.configuration.annotation.StepScope
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.builder.JobBuilder
import org.springframework.batch.core.job.parameters.DefaultJobParametersValidator
import org.springframework.batch.core.repository.JobRepository
import org.springframework.batch.core.step.Step
import org.springframework.batch.core.step.builder.ChunkOrientedStepBuilder
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.transaction.PlatformTransactionManager

@Configuration
class CollectionPlayerSyncJobConfig(
    private val jobRepository: JobRepository,
    private val txManager: PlatformTransactionManager,
    private val entityManagerFactory: EntityManagerFactory,
    private val collectionPlayerJpaRepository: CollectionPlayerJpaRepository,
    private val assembler: StatsBattleAssembler,
) {
    companion object {
        const val JOB_NAME = "statsPlayerSyncJob"
        const val DATE_PARAMETER_NAME = "collectionPlayerSyncJobDateJobParameter"
        const val RANK_BATTLE_STEP_NAME = "collectionPlayerSyncFromRankBattleStep"
        const val RESULT_BATTLE_STEP_NAME = "collectionPlayerSyncFromResultBattleStep"
        private const val CHUNK_SIZE = 1000
    }

    @Bean(DATE_PARAMETER_NAME)
    @JobScope
    fun dateJobParameter() = DateJobParameter()

    @Bean(JOB_NAME)
    fun collectionPlayerSyncJob(): Job =
        JobBuilder(JOB_NAME, jobRepository)
            .validator(
                DefaultJobParametersValidator(
                    arrayOf(DateJobParameter.KEY),
                    arrayOf(),
                ),
            ).start(collectionPlayerSyncFromRankBattleStep())
            .next(collectionPlayerSyncFromResultBattleStep())
            .build()

    @Bean(RANK_BATTLE_STEP_NAME)
    @JobScope
    fun collectionPlayerSyncFromRankBattleStep(): Step =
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
    fun collectionPlayerSyncFromResultBattleStep(): Step =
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
            name = "collectionPlayerSyncRankBattleReader",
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
            name = "collectionPlayerSyncResultBattleReader",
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

    @Bean
    @StepScope
    fun statsRankBattlePlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter<StatsRankBattleEntity>(collectionPlayerJpaRepository, assembler::assembleRank)

    @Bean
    @StepScope
    fun statsResultBattlePlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter<StatsResultBattleEntity>(collectionPlayerJpaRepository, assembler::assembleResult)
}
