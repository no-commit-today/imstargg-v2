package com.imstargg.batch.statistics.job.patch

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.domain.StatsBattle
import com.imstargg.batch.statistics.domain.StatsRankBattle
import com.imstargg.batch.statistics.domain.StatsResultBattle
import com.imstargg.batch.statistics.domain.patch.BrawlerBattleBanPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.BrawlerBattleRankPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.BrawlerBattleResultPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.BrawlerEnemyBattleResultPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.BrawlerPairBattleResultPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.BrawlerTrioBattleResultPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.PatchDateRange
import com.imstargg.batch.statistics.domain.patch.PatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.PatchStatsTable
import com.imstargg.batch.statistics.domain.patch.StagingPatchId
import com.imstargg.batch.statistics.domain.patch.StatsCheckpointUpdate
import com.imstargg.batch.statistics.domain.rankedThreeVsThree
import com.imstargg.batch.statistics.domain.showdown
import com.imstargg.batch.statistics.domain.threeVsThree
import com.imstargg.batch.statistics.implement.patch.PatchStatsAggregation
import com.imstargg.batch.statistics.implement.patch.PatchStatsRangeAligner
import com.imstargg.batch.statistics.implement.patch.PatchStatsRebuildTask
import com.imstargg.batch.statistics.implement.patch.PatchStatsTask
import com.imstargg.batch.statistics.implement.patch.PatchStatsTestSupport
import com.imstargg.batch.statistics.implement.patch.PatchStatsWriter
import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.CollectionEventModeType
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
import com.ninjasquad.springmockk.MockkSpyBean
import com.zaxxer.hikari.HikariDataSource
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.batch.core.BatchStatus
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.parameters.InvalidJobParametersException
import org.springframework.batch.core.job.parameters.JobParameters
import org.springframework.batch.core.job.parameters.JobParametersBuilder
import org.springframework.batch.core.launch.JobOperator
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.context.ApplicationContext
import org.springframework.core.env.ConfigurableEnvironment
import org.springframework.core.env.MapPropertySource
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime

/**
 * 재집계 잡을 운영과 같은 경로([JobOperator.start])로 실행해, 실행 인자가 잡까지 전달되고 유형마다 재집계가 도는지 고정한다.
 *
 * 잡 저장소가 메모리 기반이고 이 잡에는 incrementer 가 없어, 한 JVM 에서 같은 인자로 두 번 시작하면 거부된다.
 * 그래서 실행마다 `run.id` 를 더한다(검증기가 받는 키라야 한다).
 */
class PatchStatsRebuildJobConfigTest(
    private val context: ApplicationContext,
    private val environment: ConfigurableEnvironment,
    private val jobOperator: JobOperator,
    @param:Qualifier(PatchStatsRebuildJobConfig.JOB_NAME) private val sut: Job,
    private val jdbcTemplate: JdbcTemplate,
    private val dataSource: HikariDataSource,
    resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val patchJpaRepository: BrawlStarsPatchJpaRepository,
    private val checkpointJpaRepository: StatsCheckpointJpaRepository,
    private val entityManager: EntityManager,
    private val rangeAligner: PatchStatsRangeAligner,
    private val aggregations: PatchStatsAggregations,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @MockkSpyBean
    private lateinit var rebuildTask: PatchStatsRebuildTask

    @MockkSpyBean
    private lateinit var writer: PatchStatsWriter

    private val support =
        PatchStatsTestSupport(
            jdbcTemplate = jdbcTemplate,
            resultBattleJpaRepository = resultBattleJpaRepository,
            rankBattleJpaRepository = rankBattleJpaRepository,
        )

    private val now: Instant = OffsetDateTime.parse("2026-11-20T10:00:00+09:00").toInstant()
    private val createdAt: Instant = now.minus(Duration.ofHours(1))
    private val range1111 = PatchDateRange(LocalDate.of(2026, 11, 12), null)

    private val savedResults = mutableListOf<StatsResultBattle>()
    private val savedRanks = mutableListOf<StatsRankBattle>()
    private var battleKeySeq = 0

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `재집계 잡이 이름표의 이름으로 있다`() {
        // when
        val jobs = context.getBeansOfType(Job::class.java)

        // then: 이름 표를 그대로 옮겨 적는다. 상수를 참조하면 상수가 틀려도 테스트가 통과한다.
        assertThat(jobs.keys).contains("patchStatsRebuildJob")
        assertThat(jobs.getValue("patchStatsRebuildJob").name).isEqualTo("patchStatsRebuildJob")
    }

    @Test
    fun `patchDate 가 없으면 시작할 수 없고 incrementer 가 없다`() {
        // when & then
        assertThatThrownBy { sut.jobParametersValidator.validate(JobParameters()) }
            .isInstanceOf(InvalidJobParametersException::class.java)
        assertThat(sut.jobParametersIncrementer).isNull()
    }

    @Test
    fun `유형을 주지 않으면 여섯 유형을 모두 재집계한다`() {
        // given: 평소 잡으로 채운 뒤 통계를 SQL 로 흐트러뜨린다. 재집계가 돌지 않으면 처음부터 집계한 값과 다르다.
        val patchId = savePatch()
        saveBattles()
        fillAllTypes()
        StatsType.entries.forEach { breakStats(it, patchId) }
        val before = checkpointsOf(patchId)

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        StatsType.entries.forEach { statsType ->
            assertRebuiltFromScratch(statsType, patchId)
            assertThat(versionOf(statsType, patchId)).`as`(statsType.name).isEqualTo(before.getValue(statsType).version + 1)
        }
        assertNoStaging(patchId)
    }

    @Test
    fun `유형을 주면 그 유형만 재집계한다`() {
        // given
        val patchId = savePatch()
        saveBattles()
        fillAllTypes()
        breakStats(StatsType.BRAWLER_PAIR_BATTLE_RESULT, patchId)
        val before = checkpointsOf(patchId)

        // when
        val execution = jobOperator.start(sut, jobParameters(statsType = "BRAWLER_PAIR_BATTLE_RESULT"))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertRebuiltFromScratch(StatsType.BRAWLER_PAIR_BATTLE_RESULT, patchId)
        assertThat(versionOf(StatsType.BRAWLER_PAIR_BATTLE_RESULT, patchId))
            .isEqualTo(before.getValue(StatsType.BRAWLER_PAIR_BATTLE_RESULT).version + 1)
        (StatsType.entries - StatsType.BRAWLER_PAIR_BATTLE_RESULT).forEach { statsType ->
            assertThat(versionOf(statsType, patchId)).`as`(statsType.name).isEqualTo(before.getValue(statsType).version)
        }
        assertNoStaging(patchId)
    }

    @Test
    fun `모르는 유형이면 실패한다`() {
        // given
        val patchId = savePatch()
        saveBattles()
        fillAllTypes()
        val before = checkpointSnapshots()

        // when
        val execution = jobOperator.start(sut, jobParameters(statsType = "brawler_pair"))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.FAILED)
        assertThat(execution.allFailureExceptions).anyMatch { it is IllegalArgumentException }
        assertThat(checkpointSnapshots()).isEqualTo(before)
        assertNoStaging(patchId)
    }

    /** 키를 잘못 쓰면 `statsType` 이 빠진 것과 같아 여섯 유형을 모두 돈다. 시작 앞에서 거절한다. */
    @Test
    fun `모르는 인자 키가 있으면 시작하지 않는다`() {
        // given
        val patchId = savePatch()
        saveBattles()
        fillAllTypes()
        val before = checkpointSnapshots()
        val misspelled =
            JobParametersBuilder()
                .addString("patchDate", "2026-11-11")
                .addLong("run.id", System.nanoTime())
                .addString("statType", "BRAWLER_PAIR_BATTLE_RESULT")
                .toJobParameters()

        // when & then
        assertThatThrownBy { jobOperator.start(sut, misspelled) }
            .isInstanceOf(InvalidJobParametersException::class.java)
            .hasMessageContaining("statType")
        assertThat(checkpointSnapshots()).isEqualTo(before)
        assertNoStaging(patchId)
    }

    /**
     * `--statsType=…` 는 잡 인자가 아니라 애플리케이션 속성이 된다(Boot 의 잡 러너는 옵션이 아닌 인자만 잡 인자로 쓴다).
     * 새 컨텍스트를 띄우지 않고, 그 속성을 주입받은 환경에 더해 흉내 낸다.
     */
    @Test
    fun `인자를 옵션(--)으로 주면 실패한다`() {
        // given
        val patchId = savePatch()
        saveBattles()
        fillAllTypes()
        val before = checkpointSnapshots()
        val optionArgs = MapPropertySource("testOptionArgs", mapOf("statsType" to "BRAWLER_PAIR_BATTLE_RESULT"))
        environment.propertySources.addFirst(optionArgs)
        try {
            // when
            val execution = jobOperator.start(sut, jobParameters())

            // then
            assertThat(execution.status).isEqualTo(BatchStatus.FAILED)
            assertThat(execution.allFailureExceptions)
                .anyMatch { it is IllegalArgumentException && it.message.orEmpty().contains("statsType") }
            assertThat(checkpointSnapshots()).isEqualTo(before)
            assertNoStaging(patchId)
        } finally {
            environment.propertySources.remove(optionArgs.name)
        }
    }

    @Test
    fun `진짜 체크포인트가 없는 유형은 건너뛰고 나머지를 한다`() {
        // given
        val patchId = savePatch()
        saveBattles()
        regularTask().execute(aggregations.brawlerBattleResult)
        breakStats(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        val before = checkpointOf(StatsType.BRAWLER_BATTLE_RESULT, patchId)

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertRebuiltFromScratch(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        assertThat(versionOf(StatsType.BRAWLER_BATTLE_RESULT, patchId)).isEqualTo(before.version + 1)
        (StatsType.entries - StatsType.BRAWLER_BATTLE_RESULT).forEach { statsType ->
            assertThat(checkpointJpaRepository.findAllByStatsType(statsType)).`as`(statsType.name).isEmpty()
        }
        assertNoStaging(patchId)
    }

    /**
     * 잡의 스텝 안에서는 영속성 컨텍스트가 스텝 내내 살아 있어, 재집계가 체크포인트를 다시 읽어도 처음 읽은 값이 올 수 있다.
     * 태스크를 스텝 밖에서 부르는 `PatchStatsRebuildTaskTest` 로는 보이지 않아 잡 경로로 고정한다.
     */
    @Test
    fun `교체 직전에 다른 프로세스가 진짜 체크포인트를 고쳐도 다시 읽어 교체한다`() {
        // given
        val patchId = savePatch()
        saveBattles()
        regularTask().execute(aggregations.brawlerBattleResult)
        breakStats(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        var bumped = false
        every {
            writer.swapStaging(
                table = any(),
                brawlStarsPatchId = any(),
                checkpoint = any(),
                stagingCheckpointId = any(),
                stagingVersion = any(),
            )
        } answers {
            if (!bumped) {
                bumped = true
                // 다른 파드의 평소 잡이 저장한 것처럼 SQL 로 수정 번호만 올린다. 평소 태스크를 여기서 돌리면
                // 같은 스레드의 영속성 컨텍스트를 함께 써서 다른 프로세스가 되지 못한다.
                jdbcTemplate.update(
                    "update stats_checkpoint set version = version + 1 where stats_checkpoint_id = ?",
                    thirdArg<StatsCheckpointUpdate>().checkpointId,
                )
            }
            callOriginal()
        }

        // when
        val execution = jobOperator.start(sut, jobParameters(statsType = "BRAWLER_BATTLE_RESULT"))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        verify(exactly = 2) {
            writer.swapStaging(
                table = any(),
                brawlStarsPatchId = any(),
                checkpoint = any(),
                stagingCheckpointId = any(),
                stagingVersion = any(),
            )
        }
        assertRebuiltFromScratch(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        assertNoStaging(patchId)
    }

    /**
     * 운영 DB 는 쉬는 세션을 `idle_session_timeout`(40분)에 끊고, 쌓기는 몇 시간 걸린다. 태스크가 쌓기 앞에서 잡은 연결을
     * 쌓는 동안 쥐고 있으면 교체 앞의 체크포인트 읽기가 끊긴 연결에서 실패한다
     * (`docs/superpowers/specs/2026-11-28-patch-stats-rebuild-design.md` 9장).
     * 쌓기를 마친 때(마지막 임시 저장 직후) 쉬는 세션을 끊어 흉내 낸다. 스텝 안에서만 생기는 일이라 잡 경로로 고정한다.
     */
    @Test
    fun `쌓는 동안 쉬던 세션을 DB 가 끊어도 교체한다`() {
        // given
        val patchId = savePatch()
        saveBattles()
        regularTask().execute(aggregations.brawlerBattleResult)
        breakStats(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        val battleIdCap = checkpointOf(StatsType.BRAWLER_BATTLE_RESULT, patchId).lastReadBattleId
        var terminatedCount = 0
        every { writer.add(table = any(), brawlStarsPatchId = any(), checkpoint = any(), counts = any()) } answers {
            val rowCount = callOriginal()
            if (StagingPatchId.isStaging(secondArg()) && thirdArg<StatsCheckpointUpdate>().lastReadBattleId == battleIdCap) {
                terminateIdleSessions()
                terminatedCount++
            }
            rowCount
        }

        // when
        val execution = jobOperator.start(sut, jobParameters(statsType = "BRAWLER_BATTLE_RESULT"))

        // then
        assertThat(terminatedCount).isEqualTo(1)
        assertThat(execution.allFailureExceptions).isEmpty()
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertRebuiltFromScratch(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        assertNoStaging(patchId)
    }

    @Test
    fun `한 유형이 실패하면 잡이 실패하고 앞선 유형은 바뀐 채 남는다`() {
        // given
        val patchId = savePatch()
        saveBattles()
        fillAllTypes()
        val before = checkpointsOf(patchId)
        every {
            rebuildTask.execute(
                match<PatchStatsAggregation<StatsResultBattle>> { it.statsType == StatsType.BRAWLER_ENEMY_BATTLE_RESULT },
                any(),
            )
        } throws IllegalStateException("상대 통계 재집계 실패")

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.FAILED)
        assertThat(execution.allFailureExceptions).anyMatch { it.message == "상대 통계 재집계 실패" }
        listOf(StatsType.BRAWLER_BATTLE_RESULT, StatsType.BRAWLER_BATTLE_RANK).forEach { statsType ->
            assertThat(versionOf(statsType, patchId)).`as`(statsType.name).isEqualTo(before.getValue(statsType).version + 1)
        }
        listOf(
            StatsType.BRAWLER_ENEMY_BATTLE_RESULT,
            StatsType.BRAWLER_PAIR_BATTLE_RESULT,
            StatsType.BRAWLER_TRIO_BATTLE_RESULT,
            StatsType.BRAWLER_BATTLE_BAN,
        ).forEach { statsType ->
            assertThat(versionOf(statsType, patchId)).`as`(statsType.name).isEqualTo(before.getValue(statsType).version)
        }
    }

    /**
     * 운영 DB 의 `idle_session_timeout` 을 흉내 내, 문장을 실행하지 않는 다른 세션을 모두 끊는다.
     * 풀에서 쉬는 연결은 운영에서 keepalive 가 살려 두고 꺼낼 때 확인하므로, 풀에서 내보내 새로 잡게 한다.
     * 그러면 끊겨 남는 것은 풀 밖에서 누가 꺼내 쥔 채 쉬는 연결뿐이다.
     * 끊을 세션은 풀을 비우기 전에 고른다. 비운 뒤에 고르면 풀이 곧바로 채운 새 연결까지 끊어, 꺼낼 때 확인을 건너뛰는 새 연결이 끊긴 채 나간다.
     */
    private fun terminateIdleSessions() {
        val idleSessionIds =
            jdbcTemplate.queryForList(
                "select session_id from information_schema.sessions where session_id <> session_id() and executing_statement is null",
                Int::class.java,
            )
        dataSource.hikariPoolMXBean.softEvictConnections()
        idleSessionIds.forEach { jdbcTemplate.queryForObject("select abort_session(?)", Boolean::class.java, it) }
    }

    private fun jobParameters(statsType: String? = null): JobParameters =
        JobParametersBuilder()
            .addString("patchDate", "2026-11-11")
            .addLong("run.id", System.nanoTime())
            .apply { statsType?.let { addString("statsType", it) } }
            .toJobParameters()

    /** 평소 잡(시각을 고정한 것)으로 여섯 유형을 채우고, 유형마다 통계 줄이 있는지 본다. */
    private fun fillAllTypes() {
        val task = regularTask()
        task.execute(aggregations.brawlerBattleResult)
        task.execute(aggregations.brawlerBattleRank)
        task.execute(aggregations.brawlerEnemyBattleResult)
        task.execute(aggregations.brawlerPairBattleResult)
        task.execute(aggregations.brawlerTrioBattleResult)
        task.execute(aggregations.brawlerBattleBan)
        val patchId = patchJpaRepository.findAll().single().id!!
        StatsType.entries.forEach { assertThat(statsOf(it, patchId)).`as`(it.name).isNotEmpty }
    }

    /** 체크포인트는 그대로 두고 값만 틀리게 고친다. 여섯 테이블 모두 total_count 가 있다. */
    private fun breakStats(
        statsType: StatsType,
        patchId: Long,
    ) {
        jdbcTemplate.update(
            "update ${tableOf(statsType).name} set total_count = total_count + 1000 where brawlstars_patch_id = ?",
            patchId,
        )
    }

    /** 통계가 "범위 안이고 id 가 체크포인트 이하"인 저장한 전투를 처음부터 집계한 값과 같다. */
    private fun assertRebuiltFromScratch(
        statsType: StatsType,
        patchId: Long,
    ) {
        when (statsType) {
            StatsType.BRAWLER_BATTLE_RESULT ->
                assertStats(
                    statsType = statsType,
                    aggregator = BrawlerBattleResultPatchStatsAggregator(),
                    saved = savedResults,
                    patchId = patchId,
                )
            StatsType.BRAWLER_BATTLE_RANK ->
                assertStats(
                    statsType = statsType,
                    aggregator = BrawlerBattleRankPatchStatsAggregator(),
                    saved = savedRanks,
                    patchId = patchId,
                )
            StatsType.BRAWLER_ENEMY_BATTLE_RESULT ->
                assertStats(
                    statsType = statsType,
                    aggregator = BrawlerEnemyBattleResultPatchStatsAggregator(),
                    saved = savedResults,
                    patchId = patchId,
                )
            StatsType.BRAWLER_PAIR_BATTLE_RESULT ->
                assertStats(
                    statsType = statsType,
                    aggregator = BrawlerPairBattleResultPatchStatsAggregator(),
                    saved = savedResults,
                    patchId = patchId,
                )
            StatsType.BRAWLER_TRIO_BATTLE_RESULT ->
                assertStats(
                    statsType = statsType,
                    aggregator = BrawlerTrioBattleResultPatchStatsAggregator(),
                    saved = savedResults,
                    patchId = patchId,
                )
            StatsType.BRAWLER_BATTLE_BAN ->
                assertStats(
                    statsType = statsType,
                    aggregator = BrawlerBattleBanPatchStatsAggregator(),
                    saved = savedResults,
                    patchId = patchId,
                )
        }
    }

    private fun <TBattle : StatsBattle> assertStats(
        statsType: StatsType,
        aggregator: PatchStatsAggregator<TBattle>,
        saved: List<TBattle>,
        patchId: Long,
    ) {
        val checkpoint = checkpointOf(statsType, patchId)
        assertThat(PatchDateRange(checkpoint.appliedStartDate, checkpoint.appliedEndDate)).isEqualTo(range1111)
        val battles = saved.filter { range1111.contains(it.battleDate) && it.id <= checkpoint.lastReadBattleId }
        val actual = statsOf(statsType, patchId)
        assertThat(actual).`as`(statsType.name).isNotEmpty
        assertThat(actual).`as`(statsType.name).isEqualTo(support.expectedOf(aggregator, battles))
    }

    /** 어느 유형에도 임시 통계 줄과 임시 체크포인트 줄이 없다. */
    private fun assertNoStaging(patchId: Long) {
        StatsType.entries.forEach { assertThat(statsOf(it, StagingPatchId.of(patchId))).`as`(it.name).isEmpty() }
        assertThat(checkpointJpaRepository.findAll().filter { StagingPatchId.isStaging(it.brawlStarsPatchId) }).isEmpty()
    }

    private fun statsOf(
        statsType: StatsType,
        patchId: Long,
    ): Map<List<String>, List<Long>> {
        val table = tableOf(statsType)
        return support.statsOf(
            tableName = table.name,
            keyColumns = table.keyColumns,
            countColumns = table.countColumns,
            brawlStarsPatchId = patchId,
        )
    }

    private fun tableOf(statsType: StatsType): PatchStatsTable =
        when (statsType) {
            StatsType.BRAWLER_BATTLE_RESULT -> aggregations.brawlerBattleResult.table
            StatsType.BRAWLER_BATTLE_RANK -> aggregations.brawlerBattleRank.table
            StatsType.BRAWLER_ENEMY_BATTLE_RESULT -> aggregations.brawlerEnemyBattleResult.table
            StatsType.BRAWLER_PAIR_BATTLE_RESULT -> aggregations.brawlerPairBattleResult.table
            StatsType.BRAWLER_TRIO_BATTLE_RESULT -> aggregations.brawlerTrioBattleResult.table
            StatsType.BRAWLER_BATTLE_BAN -> aggregations.brawlerBattleBan.table
        }

    private fun checkpointsOf(patchId: Long): Map<StatsType, StatsCheckpointEntity> =
        StatsType.entries.associateWith { checkpointOf(it, patchId) }

    private fun checkpointSnapshots(): List<List<Any?>> =
        checkpointJpaRepository
            .findAll()
            .map {
                listOf(
                    it.id,
                    it.statsType,
                    it.brawlStarsPatchId,
                    it.lastReadBattleId,
                    it.appliedStartDate,
                    it.appliedEndDate,
                    it.version,
                )
            }.sortedBy { it[0] as Long }

    private fun versionOf(
        statsType: StatsType,
        patchId: Long,
    ): Long = checkpointOf(statsType, patchId).version

    private fun checkpointOf(
        statsType: StatsType,
        patchId: Long,
    ): StatsCheckpointEntity = checkpointJpaRepository.findAllByStatsType(statsType).single { it.brawlStarsPatchId == patchId }

    /** 상한 id 는 실행 시각에서 8일 안에 저장된 원본에서 찾으므로, 평소 잡의 시각을 원본에 맞춰 고정한다. */
    private fun regularTask(): PatchStatsTask =
        PatchStatsTask(
            patchJpaRepository = patchJpaRepository,
            checkpointJpaRepository = checkpointJpaRepository,
            entityManager = entityManager,
            writer = writer,
            rangeAligner = rangeAligner,
            alertManager = mockk(relaxUnitFun = true),
            clock = Clock.fixed(now, KOREA_ZONE),
            checkpointBattleCount = 4,
        )

    private fun savePatch(): Long = patchJpaRepository.save(BrawlStarsPatchEntity(LocalDate.of(2026, 11, 11), "")).id!!

    /**
     * 패치 11-11 범위에 결과형 다섯(경쟁전 밴 전투 하나 포함), 순위형 셋을 둔다.
     * 두 원본 모두 범위의 첫 날(11-12)에 전투가 있어야 재집계가 거절하지 않는다.
     */
    private fun saveBattles() {
        saveResult(LocalDate.of(2026, 11, 12))
        saveResult(LocalDate.of(2026, 11, 12), trophies = 2500)
        saveResult(LocalDate.of(2026, 11, 13), result = BattleResult.DEFEAT.code)
        saveResult(LocalDate.of(2026, 11, 14), trophies = 3100)
        saveRankedBan(LocalDate.of(2026, 11, 12))
        saveRank(LocalDate.of(2026, 11, 12), battleRank = 1)
        saveRank(LocalDate.of(2026, 11, 13), battleRank = 3)
        saveRank(date = LocalDate.of(2026, 11, 14), battleRank = 2, trophies = 2500)
    }

    private fun saveResult(
        date: LocalDate,
        trophies: Int = 1500,
        result: String = BattleResult.VICTORY.code,
    ) {
        val battle =
            threeVsThree(
                collectorTeam = List(3) { trophies },
                enemies = List(3) { 2100 },
                result = result,
                battleKey = "k${++battleKeySeq}",
                battleAt = noonOf(date),
            )
        savedResults.add(support.saveResultBattle(battle, createdAt))
    }

    private fun saveRankedBan(date: LocalDate) {
        val battle =
            rankedThreeVsThree(
                ranks = List(6) { RankedRank.MYTHIC_1.value },
                bans = listOf(100L, 101L, 102L, 103L, 104L, 105L),
                battleKey = "k${++battleKeySeq}",
                battleAt = noonOf(date),
            )
        savedResults.add(support.saveResultBattle(battle, createdAt))
    }

    private fun saveRank(
        date: LocalDate,
        battleRank: Int,
        trophies: Int = 1500,
    ) {
        val battle =
            showdown(
                modeType = CollectionEventModeType.SOLO_SHOWDOWN,
                teamTrophies = listOf(listOf(trophies)) + List(9) { listOf(2100) },
                battleRank = battleRank,
                battleKey = "k${++battleKeySeq}",
                battleAt = noonOf(date),
            )
        savedRanks.add(support.saveRankBattle(battle, createdAt))
    }

    private fun noonOf(date: LocalDate): Instant = OffsetDateTime.parse("${date}T12:00:00+09:00").toInstant()
}
