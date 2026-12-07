package com.imstargg.batch.brawlstars.job

import com.imstargg.batch.brawlstars.implement.BattleEventSyncItemWriter
import com.imstargg.batch.support.parameter.DateJobParameter
import com.imstargg.batch.support.querydsl.KeysetItemReader
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRankedEventJpaRepository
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

/**
 * 통계 전투의 경쟁전 전투에서 시즌별 경쟁전 맵 목록(`battle_event_ranked_event`)을 만드는 잡. 매일 아침 전날 하루 치를 본다.
 *
 * 배틀 이벤트 등록 상태(미등록·불일치) 알림은 operation 의 `battleEventRegistrationAlertJob` 이 맡는다.
 */
@Configuration
class BattleEventSyncJobConfig(
    private val jobRepository: JobRepository,
    private val txManager: PlatformTransactionManager,
    private val entityManagerFactory: EntityManagerFactory,
    private val battleEventRankedEventJpaRepository: BattleEventRankedEventJpaRepository,
) {
    companion object {
        const val JOB_NAME = "battleEventSyncJob"
        const val DATE_PARAMETER_NAME = "battleEventSyncJobDateJobParameter"
        const val STEP_1_NAME = "battleEventSyncFromRankBattleStep"
        const val STEP_2_NAME = "battleEventSyncFromResultBattleStep"
        private const val CHUNK_SIZE = 1000
    }

    @Bean(DATE_PARAMETER_NAME)
    @JobScope
    fun dateJobParameter() = DateJobParameter()

    /**
     * incrementer 를 두지 않는다: 잡에 incrementer 가 있으면 `JobOperator.start` 가 실행 인자를 버리고
     * run.id 만 넘겨, 필수 파라미터 `date` 검증에서 매번 실패한다.
     */
    @Bean(JOB_NAME)
    fun battleEventSyncJob(): Job =
        JobBuilder(JOB_NAME, jobRepository)
            .validator(
                DefaultJobParametersValidator(
                    arrayOf(DateJobParameter.KEY),
                    arrayOf(),
                ),
            ).start(battleEventSyncFromRankBattleStep())
            .next(battleEventSyncFromResultBattleStep())
            .build()

    @Bean(STEP_1_NAME)
    @JobScope
    fun battleEventSyncFromRankBattleStep(): Step =
        ChunkOrientedStepBuilder<CollectionRankBattleEntity, CollectionRankBattleEntity>(STEP_1_NAME, jobRepository, CHUNK_SIZE)
            .transactionManager(txManager)
            .reader(battleEventSyncRankBattleReader())
            .writer(battleEventSyncFromRankBattleWriter())
            .build()

    @Bean(STEP_2_NAME)
    @JobScope
    fun battleEventSyncFromResultBattleStep(): Step =
        ChunkOrientedStepBuilder<CollectionResultBattleEntity, CollectionResultBattleEntity>(STEP_2_NAME, jobRepository, CHUNK_SIZE)
            .transactionManager(txManager)
            .reader(battleEventSyncResultBattleReader())
            .writer(battleEventSyncFromResultBattleWriter())
            .build()

    @Bean
    @StepScope
    fun battleEventSyncRankBattleReader(): KeysetItemReader<CollectionRankBattleEntity> {
        val rankBattle = QCollectionRankBattleEntity.collectionRankBattleEntity
        return KeysetItemReader(
            name = "battleEventSyncRankBattleReader",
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
    fun battleEventSyncResultBattleReader(): KeysetItemReader<CollectionResultBattleEntity> {
        val resultBattle = QCollectionResultBattleEntity.collectionResultBattleEntity
        return KeysetItemReader(
            name = "battleEventSyncResultBattleReader",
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
    fun battleEventSyncFromRankBattleWriter() =
        BattleEventSyncItemWriter<CollectionRankBattleEntity>(
            battleEventRankedEventJpaRepository = battleEventRankedEventJpaRepository,
        )

    @Bean
    @StepScope
    fun battleEventSyncFromResultBattleWriter() =
        BattleEventSyncItemWriter<CollectionResultBattleEntity>(
            battleEventRankedEventJpaRepository = battleEventRankedEventJpaRepository,
        )
}
