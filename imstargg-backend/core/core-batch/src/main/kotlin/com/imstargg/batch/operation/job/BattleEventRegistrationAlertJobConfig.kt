package com.imstargg.batch.operation.job

import com.imstargg.batch.operation.implement.AlertJobNames
import com.imstargg.batch.operation.implement.BattleEventRegistrationAlertItemWriter
import com.imstargg.batch.operation.implement.task.UnregisteredRotationEventAlertTask
import com.imstargg.batch.support.alert.AlertManager
import com.imstargg.batch.support.parameter.DateJobParameter
import com.imstargg.batch.support.querydsl.KeysetItemReader
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import jakarta.persistence.EntityManagerFactory
import org.springframework.batch.core.configuration.annotation.JobScope
import org.springframework.batch.core.configuration.annotation.StepScope
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.builder.JobBuilder
import org.springframework.batch.core.job.parameters.DefaultJobParametersValidator
import org.springframework.batch.core.repository.JobRepository
import org.springframework.batch.core.step.Step
import org.springframework.batch.core.step.builder.ChunkOrientedStepBuilder
import org.springframework.batch.core.step.builder.StepBuilder
import org.springframework.batch.infrastructure.repeat.RepeatStatus
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.transaction.PlatformTransactionManager

/**
 * 배틀 이벤트 등록 상태를 점검해 미등록·불일치를 알리는 잡. 매일 아침 전날 하루 치를 본다. 전투 기반 두 스텝 뒤에
 * 로테이션 기반 스텝이 붙는다. 저장하지 않는다(경쟁전 맵 목록은 `battleEventSyncJob` 이 만든다).
 *
 * 로테이션에 처음 나온 미등록 이벤트는 매시 `battleEventRotationAlertJob` 이 먼저 알린다. 이 잡은 그 알림이 빠진 것과
 * 아직 등록하지 않은 것을 다시 알리는 그물이다.
 *
 * 통계 전투는 허용 목록의 모드만 담으므로 전투만 보면 미지원 모드의 새 맵을 놓친다.
 * 그래서 [STEP_3_NAME] 이 그날 로테이션에 나온 미등록 이벤트를 알린다. 자세한 이유와 전투 단계와의 중복 제거
 * 방식은 [UnregisteredRotationEventAlertTask] 를 본다.
 *
 * 전투 스텝(1·2)이 실패하면 [STEP_3_NAME] 도 그날은 건너뛴다. 그 이벤트가 아직 로테이션에 있으면 다음 날 실행이
 * 다시 알린다.
 */
@Configuration
class BattleEventRegistrationAlertJobConfig(
    private val jobRepository: JobRepository,
    private val txManager: PlatformTransactionManager,
    private val entityManagerFactory: EntityManagerFactory,
    private val alertManager: AlertManager,
    private val battleEventJpaRepository: BattleEventJpaRepository,
    private val unregisteredRotationEventAlertTask: UnregisteredRotationEventAlertTask,
) {
    companion object {
        const val JOB_NAME = AlertJobNames.BATTLE_EVENT_REGISTRATION
        const val DATE_PARAMETER_NAME = "battleEventRegistrationAlertJobDateJobParameter"
        const val STEP_1_NAME = "battleEventRegistrationAlertFromRankBattleStep"
        const val STEP_2_NAME = "battleEventRegistrationAlertFromResultBattleStep"
        const val STEP_3_NAME = "battleEventRegistrationAlertFromRotationStep"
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
    fun battleEventRegistrationAlertJob(): Job =
        JobBuilder(JOB_NAME, jobRepository)
            .validator(
                DefaultJobParametersValidator(
                    arrayOf(DateJobParameter.KEY),
                    arrayOf(),
                ),
            ).start(battleEventRegistrationAlertFromRankBattleStep())
            .next(battleEventRegistrationAlertFromResultBattleStep())
            .next(battleEventRegistrationAlertFromRotationStep())
            .build()

    @Bean(STEP_1_NAME)
    @JobScope
    fun battleEventRegistrationAlertFromRankBattleStep(): Step =
        ChunkOrientedStepBuilder<CollectionRankBattleEntity, CollectionRankBattleEntity>(STEP_1_NAME, jobRepository, CHUNK_SIZE)
            .transactionManager(txManager)
            .reader(battleEventRegistrationAlertRankBattleReader())
            .writer(battleEventRegistrationAlertFromRankBattleWriter())
            .build()

    @Bean(STEP_2_NAME)
    @JobScope
    fun battleEventRegistrationAlertFromResultBattleStep(): Step =
        ChunkOrientedStepBuilder<CollectionResultBattleEntity, CollectionResultBattleEntity>(STEP_2_NAME, jobRepository, CHUNK_SIZE)
            .transactionManager(txManager)
            .reader(battleEventRegistrationAlertResultBattleReader())
            .writer(battleEventRegistrationAlertFromResultBattleWriter())
            .build()

    @Bean(STEP_3_NAME)
    @JobScope
    fun battleEventRegistrationAlertFromRotationStep(): Step =
        StepBuilder(STEP_3_NAME, jobRepository)
            .tasklet({ _, _ ->
                unregisteredRotationEventAlertTask.alert(dateJobParameter().date!!)
                RepeatStatus.FINISHED
            })
            .build()

    @Bean
    @StepScope
    fun battleEventRegistrationAlertRankBattleReader(): KeysetItemReader<CollectionRankBattleEntity> {
        val rankBattle = QCollectionRankBattleEntity.collectionRankBattleEntity
        return KeysetItemReader(
            name = "battleEventRegistrationAlertRankBattleReader",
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
    fun battleEventRegistrationAlertResultBattleReader(): KeysetItemReader<CollectionResultBattleEntity> {
        val resultBattle = QCollectionResultBattleEntity.collectionResultBattleEntity
        return KeysetItemReader(
            name = "battleEventRegistrationAlertResultBattleReader",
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
    fun battleEventRegistrationAlertFromRankBattleWriter() =
        BattleEventRegistrationAlertItemWriter<CollectionRankBattleEntity>(
            alertManager = alertManager,
            battleEventJpaRepository = battleEventJpaRepository,
        )

    @Bean
    @StepScope
    fun battleEventRegistrationAlertFromResultBattleWriter() =
        BattleEventRegistrationAlertItemWriter<CollectionResultBattleEntity>(
            alertManager = alertManager,
            battleEventJpaRepository = battleEventJpaRepository,
        )
}
