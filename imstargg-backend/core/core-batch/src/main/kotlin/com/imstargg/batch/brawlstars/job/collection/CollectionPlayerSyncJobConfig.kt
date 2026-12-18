package com.imstargg.batch.brawlstars.job.collection

import com.imstargg.batch.brawlstars.implement.collection.CollectionBattlePlayerTagReader
import com.imstargg.batch.brawlstars.implement.collection.CollectionPlayerSyncJobItemWriter
import com.imstargg.batch.support.parameter.DateJobParameter
import com.imstargg.batch.support.querydsl.KeysetItemReader
import com.imstargg.infrastructure.db.core.brawlstars.collection.BaseCollectionBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionFullBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionFullBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionResultBattleEntity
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

/**
 * 수집 전투의 팀원 태그를 수집 대상 플레이어 풀에 등록한다.
 * 통계 원본 전투(순위형 · 결과형)의 태그는 표시해서, 전체 수집 전투의 태그는 표시 없이 넣는다.
 *
 * 인자 날짜 `d` 와 [LOOKBACK_DAYS] 일 전 날짜를 날짜마다 따로 된 스텝으로 읽는다:
 * 순위형 `d` → 결과형 `d` → 순위형 `d−7` → 결과형 `d−7` → 전체 수집 `d` → 전체 수집 `d−7`.
 * 통계 원본 스텝이 먼저라 같은 실행에서 둘 다에 나온 태그는 표시된 채 들어간다.
 * 등록은 여러 번 돌려도 결과가 같다. `date=Y` 로 다시 돌리면 `Y` 와 `Y−7` 을 다시 읽는다.
 */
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

        /** 인자 날짜에서 거슬러 다시 읽는 날짜까지의 일수. */
        const val LOOKBACK_DAYS = 7L
        private const val CHUNK_SIZE = 1000
    }

    private val rankBattle = QCollectionRankBattleEntity.collectionRankBattleEntity
    private val resultBattle = QCollectionResultBattleEntity.collectionResultBattleEntity
    private val fullBattle = QCollectionFullBattleEntity.collectionFullBattleEntity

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
            battle = rankBattle,
            idPath = rankBattle.id,
            battleDatePath = rankBattle.battleDate,
            idOf = { it.id!! },
            date = date(),
        )

    @Bean
    @StepScope
    fun collectionResultBattleReader(): KeysetItemReader<CollectionResultBattleEntity> =
        battleReader(
            name = "collectionPlayerSyncResultBattleReader",
            battle = resultBattle,
            idPath = resultBattle.id,
            battleDatePath = resultBattle.battleDate,
            idOf = { it.id!! },
            date = date(),
        )

    @Bean
    @StepScope
    fun collectionRankBattleLookbackReader(): KeysetItemReader<CollectionRankBattleEntity> =
        battleReader(
            name = "collectionPlayerSyncRankBattleLookbackReader",
            battle = rankBattle,
            idPath = rankBattle.id,
            battleDatePath = rankBattle.battleDate,
            idOf = { it.id!! },
            date = lookbackDate(),
        )

    @Bean
    @StepScope
    fun collectionResultBattleLookbackReader(): KeysetItemReader<CollectionResultBattleEntity> =
        battleReader(
            name = "collectionPlayerSyncResultBattleLookbackReader",
            battle = resultBattle,
            idPath = resultBattle.id,
            battleDatePath = resultBattle.battleDate,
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
        CollectionPlayerSyncJobItemWriter<CollectionRankBattleEntity>(
            collectionPlayerJpaRepository = collectionPlayerJpaRepository,
            tagsOf = tagReader::rankTagsOf,
            statsTarget = true,
            stepLabel = RANK_BATTLE_STEP_NAME,
            date = date(),
        )

    @Bean
    @StepScope
    fun collectionResultBattlePlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter<CollectionResultBattleEntity>(
            collectionPlayerJpaRepository = collectionPlayerJpaRepository,
            tagsOf = tagReader::resultTagsOf,
            statsTarget = true,
            stepLabel = RESULT_BATTLE_STEP_NAME,
            date = date(),
        )

    @Bean
    @StepScope
    fun collectionRankBattleLookbackPlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter<CollectionRankBattleEntity>(
            collectionPlayerJpaRepository = collectionPlayerJpaRepository,
            tagsOf = tagReader::rankTagsOf,
            statsTarget = true,
            stepLabel = RANK_BATTLE_LOOKBACK_STEP_NAME,
            date = lookbackDate(),
        )

    @Bean
    @StepScope
    fun collectionResultBattleLookbackPlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter<CollectionResultBattleEntity>(
            collectionPlayerJpaRepository = collectionPlayerJpaRepository,
            tagsOf = tagReader::resultTagsOf,
            statsTarget = true,
            stepLabel = RESULT_BATTLE_LOOKBACK_STEP_NAME,
            date = lookbackDate(),
        )

    @Bean
    @StepScope
    fun collectionFullBattlePlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter<CollectionFullBattleEntity>(
            collectionPlayerJpaRepository = collectionPlayerJpaRepository,
            tagsOf = tagReader::fullTagsOf,
            statsTarget = false,
            stepLabel = FULL_BATTLE_STEP_NAME,
            date = date(),
        )

    @Bean
    @StepScope
    fun collectionFullBattleLookbackPlayerSyncJobItemWriter() =
        CollectionPlayerSyncJobItemWriter<CollectionFullBattleEntity>(
            collectionPlayerJpaRepository = collectionPlayerJpaRepository,
            tagsOf = tagReader::fullTagsOf,
            statsTarget = false,
            stepLabel = FULL_BATTLE_LOOKBACK_STEP_NAME,
            date = lookbackDate(),
        )

    private fun date(): LocalDate = requireNotNull(dateJobParameter().date) { "${DateJobParameter.KEY} 인자가 없습니다." }

    private fun lookbackDate(): LocalDate = date().minusDays(LOOKBACK_DAYS)

    /** [date] 하루의 전투를 id 차례로 읽는다. */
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

    /** [date] 하루의 전체 수집 전투를 id 차례로 읽는다. 헤더가 [BaseCollectionBattleEntity] 를 잇지 않아 [battleReader] 와 따로 둔다. */
    private fun fullBattleReader(
        name: String,
        date: LocalDate,
    ): KeysetItemReader<CollectionFullBattleEntity> =
        KeysetItemReader(
            name = name,
            entityManagerFactory = entityManagerFactory,
            pageSize = CHUNK_SIZE.toLong(),
            idPath = fullBattle.id,
            idOf = { it.id!! },
        ) { queryFactory ->
            queryFactory
                .selectFrom(fullBattle)
                .where(fullBattle.battleDate.eq(date))
        }
}
