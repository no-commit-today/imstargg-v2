package com.imstargg.batch.brawlstars.job.collection

import com.imstargg.batch.support.parameter.DateJobParameter
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.batch.core.configuration.annotation.JobScope
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.builder.JobBuilder
import org.springframework.batch.core.job.parameters.DefaultJobParametersValidator
import org.springframework.batch.core.repository.JobRepository
import org.springframework.batch.core.step.Step
import org.springframework.batch.core.step.builder.StepBuilder
import org.springframework.batch.infrastructure.repeat.RepeatStatus
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.PlatformTransactionManager
import java.sql.Date

private val log = KotlinLogging.logger {}

/**
 * 원본 전투와 전체 수집 전투의 일 파티션을 만들고 지운다.
 * 조합 통계의 월 파티션은 패치 기준 통계 1단계부터 관리하지 않는다(새 테이블은 파티션이 없다).
 */
@Configuration
class PartitionManageJobConfig(
    private val jobRepository: JobRepository,
    private val txManager: PlatformTransactionManager,
    private val jdbcTemplate: JdbcTemplate,
) {
    companion object {
        const val JOB_NAME = "partitionManageJob"
        const val DATE_PARAMETER_NAME = "partitionManageJobDateJobParameter"
        private const val CREATE_STEP_NAME = "partitionCreateStep"
        private const val DROP_STEP_NAME = "partitionDropStep"
        private const val FULL_BATTLE_CREATE_STEP_NAME = "collectionFullBattlePartitionCreateStep"
        private const val FULL_BATTLE_DROP_STEP_NAME = "collectionFullBattlePartitionDropStep"
        private const val DAYS_AHEAD = 7

        /**
         * 원본 배틀(stats_*_battle) 파티션 보존 일수.
         *
         * 45 는 패치일 등록 기한(30일)보다 길어야 하는 값이다. 범위 맞추기가 등록 기한 안의 날짜를
         * 원본에서 다시 읽으므로 보관이 그보다 짧으면 통계가 불완전해진다 — 가드: PartitionRetentionLookbackTest
         */
        const val RETENTION_DAYS = 45

        /**
         * 전체 수집 전투(collection_full_battle*) 파티션 보존 일수. 끝난 전투 날짜 14일 치와 오늘을 둔다.
         *
         * 등록 잡이 인자 날짜의 7일 전을 전체 수집 전투에서 다시 읽으므로 보관이 그보다 길어야 한다 — 가드: PartitionRetentionLookbackTest
         */
        const val FULL_BATTLE_RETENTION_DAYS = 14
    }

    @Bean(DATE_PARAMETER_NAME)
    @JobScope
    fun dateJobParameter() = DateJobParameter()

    @Bean(JOB_NAME)
    fun partitionManageJob(): Job =
        JobBuilder(JOB_NAME, jobRepository)
            .validator(
                DefaultJobParametersValidator(
                    arrayOf(DateJobParameter.KEY),
                    arrayOf(),
                ),
            ).start(partitionCreateStep())
            .next(partitionDropStep())
            .next(collectionFullBattlePartitionCreateStep())
            .next(collectionFullBattlePartitionDropStep())
            .build()

    @Bean(CREATE_STEP_NAME)
    @JobScope
    fun partitionCreateStep(): Step =
        StepBuilder(CREATE_STEP_NAME, jobRepository)
            .tasklet({ _, _ ->
                val date = dateJobParameter().date!!
                log.info { "파티션 생성 시작. date=$date, daysAhead=$DAYS_AHEAD" }
                jdbcTemplate.queryForObject(
                    "SELECT create_partitions(?, ?)",
                    Any::class.java,
                    Date.valueOf(date),
                    DAYS_AHEAD,
                )
                log.info { "파티션 생성 완료" }
                RepeatStatus.FINISHED
            }, txManager)
            .build()

    @Bean(DROP_STEP_NAME)
    @JobScope
    fun partitionDropStep(): Step =
        StepBuilder(DROP_STEP_NAME, jobRepository)
            .tasklet({ _, _ ->
                val date = dateJobParameter().date!!
                log.info { "오래된 파티션 삭제 시작. date=$date, retentionDays=$RETENTION_DAYS" }
                jdbcTemplate.queryForObject(
                    "SELECT drop_old_partitions(?, ?)",
                    Any::class.java,
                    Date.valueOf(date),
                    RETENTION_DAYS,
                )
                log.info { "오래된 파티션 삭제 완료" }
                RepeatStatus.FINISHED
            }, txManager)
            .build()

    @Bean(FULL_BATTLE_CREATE_STEP_NAME)
    @JobScope
    fun collectionFullBattlePartitionCreateStep(): Step =
        StepBuilder(FULL_BATTLE_CREATE_STEP_NAME, jobRepository)
            .tasklet({ _, _ ->
                val date = dateJobParameter().date!!
                log.info { "전체 수집 전투 파티션 생성 시작. date=$date, daysAhead=$DAYS_AHEAD" }
                jdbcTemplate.queryForObject(
                    "SELECT create_collection_full_battle_partitions(?, ?)",
                    Any::class.java,
                    Date.valueOf(date),
                    DAYS_AHEAD,
                )
                log.info { "전체 수집 전투 파티션 생성 완료" }
                RepeatStatus.FINISHED
            }, txManager)
            .build()

    @Bean(FULL_BATTLE_DROP_STEP_NAME)
    @JobScope
    fun collectionFullBattlePartitionDropStep(): Step =
        StepBuilder(FULL_BATTLE_DROP_STEP_NAME, jobRepository)
            .tasklet({ _, _ ->
                val date = dateJobParameter().date!!
                log.info { "전체 수집 전투 오래된 파티션 삭제 시작. date=$date, retentionDays=$FULL_BATTLE_RETENTION_DAYS" }
                jdbcTemplate.queryForObject(
                    "SELECT drop_old_collection_full_battle_partitions(?, ?)",
                    Any::class.java,
                    Date.valueOf(date),
                    FULL_BATTLE_RETENTION_DAYS,
                )
                log.info { "전체 수집 전투 오래된 파티션 삭제 완료" }
                RepeatStatus.FINISHED
            }, txManager)
            .build()
}
