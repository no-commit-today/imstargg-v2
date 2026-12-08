package com.imstargg.batch.brawlstars.job.collection

import com.imstargg.batch.brawlstars.implement.collection.CollectionBattlePlayerTagReader
import com.imstargg.batch.brawlstars.implement.collection.CollectionPlayerSyncJobItemWriter
import com.imstargg.batch.support.parameter.DateJobParameter
import com.imstargg.batch.support.querydsl.KeysetItemReader
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionResultBattleEntity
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
    private val tagReader: CollectionBattlePlayerTagReader,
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
        ChunkOrientedStepBuilder<CollectionRankBattleEntity, CollectionRankBattleEntity>(
            RANK_BATTLE_STEP_NAME,
            jobRepository,
            CHUNK_SIZE,
        ).transactionManager(txManager)
            .reader(collectionRankBattleReader())
            .writer(collectionRankBattlePlayerSyncJobItemWriter())
            .build()

    @Bean(RESULT_BATTLE_STEP_NAME)
    @JobScope
    fun collectionPlayerSyncFromResultBattleStep(): Step =
        ChunkOrientedStepBuilder<CollectionResultBattleEntity, CollectionResultBattleEntity>(
            RESULT_BATTLE_STEP_NAME,
            jobRepository,
            CHUNK_SIZE,
        ).transactionManager(txManager)
            .reader(collectionResultBattleReader())
            .writer(collectionResultBattlePlayerSyncJobItemWriter())
            .build()

    @Bean
    @StepScope
    fun collectionRankBattleReader(): KeysetItemReader<CollectionRankBattleEntity> {
        val rankBattle = QCollectionRankBattleEntity.collectionRankBattleEntity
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
    fun collectionResultBattleReader(): KeysetItemReader<CollectionResultBattleEntity> {
        val resultBattle = QCollectionResultBattleEntity.collectionResultBattleEntity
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
    fun collectionRankBattlePlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter<CollectionRankBattleEntity>(collectionPlayerJpaRepository, tagReader::rankTagsOf)

    @Bean
    @StepScope
    fun collectionResultBattlePlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter<CollectionResultBattleEntity>(collectionPlayerJpaRepository, tagReader::resultTagsOf)
}
