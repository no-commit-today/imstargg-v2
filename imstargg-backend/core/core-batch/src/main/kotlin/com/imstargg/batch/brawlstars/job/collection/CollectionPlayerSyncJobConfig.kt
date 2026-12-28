package com.imstargg.batch.brawlstars.job.collection

import com.imstargg.batch.brawlstars.implement.collection.CollectionBattlePlayerTagReader
import com.imstargg.batch.brawlstars.implement.collection.CollectionPlayerSyncJobItemWriter
import com.imstargg.batch.support.parameter.DateJobParameter
import com.imstargg.batch.support.querydsl.KeysetItemReader
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.infrastructure.db.core.brawlstars.collection.BaseCollectionBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionFullBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionFullBattleEntity.Companion.collectionFullBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionRankBattleEntity.Companion.collectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionResultBattleEntity.Companion.collectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.querydsl.core.types.dsl.DatePath
import com.querydsl.core.types.dsl.EntityPathBase
import com.querydsl.core.types.dsl.NumberPath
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
import java.time.LocalDate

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
        const val RANK_BATTLE_LOOKBACK_STEP_NAME = "collectionPlayerSyncFromRankBattleLookbackStep"
        const val RESULT_BATTLE_LOOKBACK_STEP_NAME = "collectionPlayerSyncFromResultBattleLookbackStep"
        const val FULL_BATTLE_STEP_NAME = "collectionPlayerSyncFromFullBattleStep"
        const val FULL_BATTLE_LOOKBACK_STEP_NAME = "collectionPlayerSyncFromFullBattleLookbackStep"

        /** 수집이 받는 가장 오래된 전투의 날짜. 그 날짜의 전투는 이날까지 늦게 저장될 수 있어 한 번 더 읽는다 */
        const val LOOKBACK_DAYS = CollectionEventModeType.MAX_BATTLE_AGE_DAYS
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
            .next(collectionPlayerSyncFromRankBattleLookbackStep())
            .next(collectionPlayerSyncFromResultBattleLookbackStep())
            .next(collectionPlayerSyncFromFullBattleStep())
            .next(collectionPlayerSyncFromFullBattleLookbackStep())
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

    @Bean(RANK_BATTLE_LOOKBACK_STEP_NAME)
    @JobScope
    fun collectionPlayerSyncFromRankBattleLookbackStep(): Step =
        ChunkOrientedStepBuilder<CollectionRankBattleEntity, CollectionRankBattleEntity>(
            RANK_BATTLE_LOOKBACK_STEP_NAME,
            jobRepository,
            CHUNK_SIZE,
        ).transactionManager(txManager)
            .reader(collectionRankBattleLookbackReader())
            .writer(collectionRankBattleLookbackPlayerSyncJobItemWriter())
            .build()

    @Bean(RESULT_BATTLE_LOOKBACK_STEP_NAME)
    @JobScope
    fun collectionPlayerSyncFromResultBattleLookbackStep(): Step =
        ChunkOrientedStepBuilder<CollectionResultBattleEntity, CollectionResultBattleEntity>(
            RESULT_BATTLE_LOOKBACK_STEP_NAME,
            jobRepository,
            CHUNK_SIZE,
        ).transactionManager(txManager)
            .reader(collectionResultBattleLookbackReader())
            .writer(collectionResultBattleLookbackPlayerSyncJobItemWriter())
            .build()

    @Bean(FULL_BATTLE_STEP_NAME)
    @JobScope
    fun collectionPlayerSyncFromFullBattleStep(): Step =
        ChunkOrientedStepBuilder<CollectionFullBattleEntity, CollectionFullBattleEntity>(
            FULL_BATTLE_STEP_NAME,
            jobRepository,
            CHUNK_SIZE,
        ).transactionManager(txManager)
            .reader(collectionFullBattleReader())
            .writer(collectionFullBattlePlayerSyncJobItemWriter())
            .build()

    @Bean(FULL_BATTLE_LOOKBACK_STEP_NAME)
    @JobScope
    fun collectionPlayerSyncFromFullBattleLookbackStep(): Step =
        ChunkOrientedStepBuilder<CollectionFullBattleEntity, CollectionFullBattleEntity>(
            FULL_BATTLE_LOOKBACK_STEP_NAME,
            jobRepository,
            CHUNK_SIZE,
        ).transactionManager(txManager)
            .reader(collectionFullBattleLookbackReader())
            .writer(collectionFullBattleLookbackPlayerSyncJobItemWriter())
            .build()

    @Bean
    @StepScope
    fun collectionRankBattleReader(): KeysetItemReader<CollectionRankBattleEntity> =
        battleReader(
            name = "collectionPlayerSyncRankBattleReader",
            battle = collectionRankBattleEntity,
            idPath = collectionRankBattleEntity.id,
            battleDatePath = collectionRankBattleEntity.battleDate,
            idOf = { it.id!! },
            date = date(),
        )

    @Bean
    @StepScope
    fun collectionResultBattleReader(): KeysetItemReader<CollectionResultBattleEntity> =
        battleReader(
            name = "collectionPlayerSyncResultBattleReader",
            battle = collectionResultBattleEntity,
            idPath = collectionResultBattleEntity.id,
            battleDatePath = collectionResultBattleEntity.battleDate,
            idOf = { it.id!! },
            date = date(),
        )

    @Bean
    @StepScope
    fun collectionRankBattleLookbackReader(): KeysetItemReader<CollectionRankBattleEntity> =
        battleReader(
            name = "collectionPlayerSyncRankBattleLookbackReader",
            battle = collectionRankBattleEntity,
            idPath = collectionRankBattleEntity.id,
            battleDatePath = collectionRankBattleEntity.battleDate,
            idOf = { it.id!! },
            date = lookbackDate(),
        )

    @Bean
    @StepScope
    fun collectionResultBattleLookbackReader(): KeysetItemReader<CollectionResultBattleEntity> =
        battleReader(
            name = "collectionPlayerSyncResultBattleLookbackReader",
            battle = collectionResultBattleEntity,
            idPath = collectionResultBattleEntity.id,
            battleDatePath = collectionResultBattleEntity.battleDate,
            idOf = { it.id!! },
            date = lookbackDate(),
        )

    @Bean
    @StepScope
    fun collectionFullBattleReader(): KeysetItemReader<CollectionFullBattleEntity> =
        fullBattleReader("collectionPlayerSyncFullBattleReader", date())

    @Bean
    @StepScope
    fun collectionFullBattleLookbackReader(): KeysetItemReader<CollectionFullBattleEntity> =
        fullBattleReader("collectionPlayerSyncFullBattleLookbackReader", lookbackDate())

    @Bean
    @StepScope
    fun collectionRankBattlePlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter(
            collectionPlayerJpaRepository = collectionPlayerJpaRepository,
            tagsOf = tagReader::rankTagsOf,
            statsTarget = true,
            date = date(),
        )

    @Bean
    @StepScope
    fun collectionResultBattlePlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter(
            collectionPlayerJpaRepository = collectionPlayerJpaRepository,
            tagsOf = tagReader::resultTagsOf,
            statsTarget = true,
            date = date(),
        )

    @Bean
    @StepScope
    fun collectionRankBattleLookbackPlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter(
            collectionPlayerJpaRepository = collectionPlayerJpaRepository,
            tagsOf = tagReader::rankTagsOf,
            statsTarget = true,
            date = lookbackDate(),
        )

    @Bean
    @StepScope
    fun collectionResultBattleLookbackPlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter(
            collectionPlayerJpaRepository = collectionPlayerJpaRepository,
            tagsOf = tagReader::resultTagsOf,
            statsTarget = true,
            date = lookbackDate(),
        )

    @Bean
    @StepScope
    fun collectionFullBattlePlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter(
            collectionPlayerJpaRepository = collectionPlayerJpaRepository,
            tagsOf = tagReader::fullTagsOf,
            statsTarget = false,
            date = date(),
        )

    @Bean
    @StepScope
    fun collectionFullBattleLookbackPlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter(
            collectionPlayerJpaRepository = collectionPlayerJpaRepository,
            tagsOf = tagReader::fullTagsOf,
            statsTarget = false,
            date = lookbackDate(),
        )

    private fun date(): LocalDate = requireNotNull(dateJobParameter().date) { "${DateJobParameter.KEY} 인자가 없습니다." }

    private fun lookbackDate(): LocalDate = date().minusDays(LOOKBACK_DAYS)

    private fun <T : BaseCollectionBattleEntity> battleReader(
        name: String,
        battle: EntityPathBase<T>,
        idPath: NumberPath<Long>,
        battleDatePath: DatePath<LocalDate>,
        idOf: (T) -> Long,
        date: LocalDate,
    ): KeysetItemReader<T> =
        KeysetItemReader(
            name = name,
            entityManagerFactory = entityManagerFactory,
            pageSize = CHUNK_SIZE.toLong(),
            idPath = idPath,
            idOf = idOf,
        ) { queryFactory ->
            queryFactory
                .selectFrom(battle)
                .where(battleDatePath.eq(date))
        }

    private fun fullBattleReader(
        name: String,
        date: LocalDate,
    ): KeysetItemReader<CollectionFullBattleEntity> =
        KeysetItemReader(
            name = name,
            entityManagerFactory = entityManagerFactory,
            pageSize = CHUNK_SIZE.toLong(),
            idPath = collectionFullBattleEntity.id,
            idOf = { it.id!! },
        ) { queryFactory ->
            queryFactory
                .selectFrom(collectionFullBattleEntity)
                .where(collectionFullBattleEntity.battleDate.eq(date))
        }
}
