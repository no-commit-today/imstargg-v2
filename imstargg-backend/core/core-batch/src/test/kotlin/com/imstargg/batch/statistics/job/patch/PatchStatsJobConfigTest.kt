package com.imstargg.batch.statistics.job.patch

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.domain.StatsResultBattle
import com.imstargg.batch.statistics.domain.patch.PatchDateRange
import com.imstargg.batch.statistics.domain.rankedThreeVsThree
import com.imstargg.batch.statistics.domain.threeVsThree
import com.imstargg.batch.statistics.implement.patch.PatchStatsTestSupport
import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.RankedRank
import com.imstargg.core.enums.StatsType
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.patch.BrawlStarsPatchEntity
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.StatsCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.support.datetime.KOREA_ZONE
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.batch.core.BatchStatus
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.parameters.JobParameters
import org.springframework.batch.core.job.parameters.JobParametersBuilder
import org.springframework.batch.core.job.parameters.RunIdIncrementer
import org.springframework.batch.core.launch.JobOperator
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.context.ApplicationContext
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime

/**
 * 잡은 애플리케이션의 시각([Clock] 빈)으로 최근 8일의 원본만 읽으므로, 이 클래스는 시각 빈을 고정해 원본 날짜를 고정한다.
 */
class PatchStatsJobConfigTest(
    private val context: ApplicationContext,
    private val jobOperator: JobOperator,
    @param:Qualifier(PatchStatsJobConfig.BRAWLER_BATTLE_RESULT_JOB_NAME) private val brawlerBattleResultJob: Job,
    @param:Qualifier(PatchStatsJobConfig.BRAWLER_BATTLE_BAN_JOB_NAME) private val brawlerBattleBanJob: Job,
    jdbcTemplate: JdbcTemplate,
    resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val patchJpaRepository: BrawlStarsPatchJpaRepository,
    private val checkpointJpaRepository: StatsCheckpointJpaRepository,
    private val aggregations: PatchStatsAggregations,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @MockkBean(relaxed = true)
    private lateinit var clock: Clock

    // 이름 표를 그대로 옮겨 적는다. 상수를 참조하면 상수가 틀려도 테스트가 통과한다.
    private val jobNames =
        listOf(
            "brawlerBattleResultPatchStatsJob",
            "brawlerBattleRankPatchStatsJob",
            "brawlerEnemyBattleResultPatchStatsJob",
            "brawlerPairBattleResultPatchStatsJob",
            "brawlerTrioBattleResultPatchStatsJob",
            "brawlerBattleBanPatchStatsJob",
        )

    private val support =
        PatchStatsTestSupport(
            jdbcTemplate = jdbcTemplate,
            resultBattleJpaRepository = resultBattleJpaRepository,
            rankBattleJpaRepository = rankBattleJpaRepository,
        )
    private val aggregation = aggregations.brawlerBattleResult

    private val now: Instant = OffsetDateTime.parse("2026-11-20T10:00:00+09:00").toInstant()
    private val createdAt: Instant = now.minus(Duration.ofHours(1))

    private val savedResults = mutableListOf<StatsResultBattle>()
    private var battleKeySeq = 0

    @BeforeEach
    fun setUp() {
        every { clock.instant() } returns now
        every { clock.millis() } returns now.toEpochMilli()
        every { clock.zone } returns KOREA_ZONE
    }

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `패치 통계 잡 여섯 개가 이름표의 이름으로 있다`() {
        // when
        val jobs = context.getBeansOfType(Job::class.java)

        // then
        assertThat(jobs.keys).containsAll(jobNames)
        jobNames.forEach { assertThat(jobs.getValue(it).name).isEqualTo(it) }
    }

    @Test
    fun `파라미터 없이 시작할 수 있고 실행마다 새 인스턴스가 된다`() {
        jobNames.forEach { jobName ->
            // given
            val job = context.getBean(jobName, Job::class.java)

            // when
            val validation = runCatching { job.jobParametersValidator.validate(JobParameters()) }

            // then
            assertThat(validation.isSuccess).`as`(jobName).isTrue()
            assertThat(job.jobParametersIncrementer).`as`(jobName).isInstanceOf(RunIdIncrementer::class.java)
        }
    }

    /**
     * 잡의 스텝 안에서는 영속성 컨텍스트가 스텝 내내 살아 있어, 범위를 맞춘 뒤 체크포인트를 다시 읽어도 처음 읽은 값이 올 수 있다.
     * 태스크를 스텝 밖에서 부르는 `PatchStatsRangeAlignTest` 로는 보이지 않아 잡 경로로 고정한다.
     */
    @Test
    fun `패치가 등록되어 범위를 맞춘 실행도 끝까지 간다`() {
        // given: 패치 11-03 의 줄이 끝 없는 범위로 만들어진다.
        (4..19).forEach { day ->
            saveResult(date(day))
            saveResult(date = date(day), trophies = 2500, result = BattleResult.DEFEAT.code)
        }
        val patch1103 = savePatch(date(3))
        val first = jobOperator.start(brawlerBattleResultJob, jobParameters())
        assertThat(first.status).`as` { first.allFailureExceptions.toString() }.isEqualTo(BatchStatus.COMPLETED)
        assertThat(assertStats(patch1103, PatchDateRange(date(4), null))).isNotEmpty

        // 패치 11-11 이 등록되어 11-03 의 범위가 줄어야 한다. 새 패치의 범위에 전투가 더 들어온다.
        val patch1111 = savePatch(date(11))
        val added = saveResult(date(19), trophies = 3100)

        // when
        val second = jobOperator.start(brawlerBattleResultJob, jobParameters())

        // then
        assertThat(second.status).`as` { second.allFailureExceptions.toString() }.isEqualTo(BatchStatus.COMPLETED)
        assertThat(assertStats(patch1103, PatchDateRange(date(4), date(10)))).isNotEmpty
        assertThat(assertStats(patch1111, PatchDateRange(date(12), null))).isNotEmpty
        assertThat(checkpointOf(patch1103).lastReadBattleId).isEqualTo(added.id)
        assertThat(checkpointOf(patch1111).lastReadBattleId).isEqualTo(added.id)
    }

    /** 잡 이름만으로는 스텝이 밴 집계를 돌리는지 알 수 없어, 밴 잡을 한 번 돌려 밴 테이블에 쓰는지 본다. */
    @Test
    fun `밴 잡은 경쟁전의 밴을 밴 테이블에 쓴다`() {
        // given
        (4..19).forEach { day ->
            saveResult(date(day))
            saveRankedBan(date(day))
        }
        val patch1103 = savePatch(date(3))

        // when
        val execution = jobOperator.start(brawlerBattleBanJob, jobParameters())

        // then
        assertThat(execution.status).`as` { execution.allFailureExceptions.toString() }.isEqualTo(BatchStatus.COMPLETED)
        val ban = aggregations.brawlerBattleBan
        val checkpoint =
            checkpointJpaRepository
                .findAllByStatsType(
                    StatsType.BRAWLER_BATTLE_BAN,
                ).single { it.brawlStarsPatchId == patch1103 }
        val battles = savedResults.filter { it.id <= checkpoint.lastReadBattleId }
        val actual =
            support.statsOf(
                tableName = ban.table.name,
                keyColumns = ban.table.keyColumns,
                countColumns = ban.table.countColumns,
                brawlStarsPatchId = patch1103,
            )
        assertThat(actual).isNotEmpty
        assertThat(actual).isEqualTo(support.expectedOf(ban.createAggregator(), battles))
        assertThat(
            support.statsOf(
                tableName = aggregation.table.name,
                keyColumns = aggregation.table.keyColumns,
                countColumns = aggregation.table.countColumns,
                brawlStarsPatchId = patch1103,
            ),
        ).isEmpty()
    }

    /** 잡 저장소가 메모리 기반이라 같은 인자로 두 번 시작하면 거부된다. 실행마다 `run.id` 를 더한다. */
    private fun jobParameters(): JobParameters =
        JobParametersBuilder()
            .addLong("run.id", System.nanoTime())
            .toJobParameters()

    /** 체크포인트 줄의 적용한 범위가 range 와 같고, 통계가 "range 안이고 id 가 체크포인트 이하"인 전투를 처음부터 집계한 값과 같은지 본다. */
    private fun assertStats(
        patchId: Long,
        range: PatchDateRange,
    ): Map<List<String>, List<Long>> {
        val checkpoint = checkpointOf(patchId)
        assertThat(PatchDateRange(checkpoint.appliedStartDate, checkpoint.appliedEndDate)).isEqualTo(range)
        val battles = savedResults.filter { range.contains(it.battleDate) && it.id <= checkpoint.lastReadBattleId }
        val actual =
            support.statsOf(
                tableName = aggregation.table.name,
                keyColumns = aggregation.table.keyColumns,
                countColumns = aggregation.table.countColumns,
                brawlStarsPatchId = patchId,
            )
        assertThat(actual)
            .describedAs("${aggregation.table.name} patch=$patchId")
            .isEqualTo(support.expectedOf(aggregation.createAggregator(), battles))
        return actual
    }

    private fun checkpointOf(patchId: Long): StatsCheckpointEntity =
        checkpointJpaRepository.findAllByStatsType(aggregation.statsType).single { it.brawlStarsPatchId == patchId }

    private fun savePatch(patchDate: LocalDate): Long = patchJpaRepository.save(BrawlStarsPatchEntity(patchDate, "")).id!!

    private fun date(dayOfMonth: Int): LocalDate = LocalDate.of(2026, 11, dayOfMonth)

    /** 3대3 결과형 전투. 상대는 2000 이상이라 봇 전투가 아니다. */
    private fun saveResult(
        date: LocalDate,
        trophies: Int = 1500,
        result: String = BattleResult.VICTORY.code,
    ): StatsResultBattle {
        val battle =
            threeVsThree(
                collectorTeam = List(3) { trophies },
                enemies = List(3) { 2100 },
                result = result,
                battleKey = "k${++battleKeySeq}",
                battleAt = OffsetDateTime.parse("${date}T12:00:00+09:00").toInstant(),
            )
        return support.saveResultBattle(battle, createdAt).also { savedResults.add(it) }
    }

    /** 여섯 명 모두 신화이고 여섯 팀원이 모두 밴한 경쟁전. */
    private fun saveRankedBan(date: LocalDate): StatsResultBattle {
        val battle =
            rankedThreeVsThree(
                ranks = List(6) { RankedRank.MYTHIC_1.value },
                bans = listOf(100L, 101L, 102L, 103L, 104L, 105L),
                battleKey = "k${++battleKeySeq}",
                battleAt = OffsetDateTime.parse("${date}T12:00:00+09:00").toInstant(),
            )
        return support.saveResultBattle(battle, createdAt).also { savedResults.add(it) }
    }
}
