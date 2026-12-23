package com.imstargg.batch.statistics.implement.patch

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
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
import com.imstargg.batch.statistics.domain.patch.PatchStatsCount
import com.imstargg.batch.statistics.domain.patch.PatchStatsTable
import com.imstargg.batch.statistics.domain.patch.StagingPatchId
import com.imstargg.batch.statistics.domain.patch.StatsCheckpointUpdate
import com.imstargg.batch.statistics.domain.rankedThreeVsThree
import com.imstargg.batch.statistics.domain.showdown
import com.imstargg.batch.statistics.domain.threeVsThree
import com.imstargg.batch.statistics.implement.StatsBattleAssembler
import com.imstargg.batch.statistics.job.patch.PatchStatsAggregations
import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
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
import io.mockk.mockk
import jakarta.persistence.EntityManager
import jakarta.persistence.EntityManagerFactory
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId

class PatchStatsTaskTest(
    entityManagerFactory: EntityManagerFactory,
    private val jdbcTemplate: JdbcTemplate,
    resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val patchJpaRepository: BrawlStarsPatchJpaRepository,
    private val checkpointJpaRepository: StatsCheckpointJpaRepository,
    private val entityManager: EntityManager,
    private val writer: PatchStatsWriter,
    private val rangeAligner: PatchStatsRangeAligner,
    assembler: StatsBattleAssembler,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val support =
        PatchStatsTestSupport(
            jdbcTemplate = jdbcTemplate,
            resultBattleJpaRepository = resultBattleJpaRepository,
            rankBattleJpaRepository = rankBattleJpaRepository,
        )
    private val resultReader = StatsResultBattleReader(entityManagerFactory = entityManagerFactory, pageSize = 2, assembler = assembler)
    private val rankReader = StatsRankBattleReader(entityManagerFactory = entityManagerFactory, pageSize = 2, assembler = assembler)
    private val aggregations = PatchStatsAggregations(resultReader, rankReader)

    private val now: Instant = OffsetDateTime.parse("2026-11-20T10:00:00+09:00").toInstant()
    private val defaultCreatedAt: Instant = now.minus(Duration.ofHours(1))
    private val range1103 = PatchDateRange(LocalDate.of(2026, 11, 4), LocalDate.of(2026, 11, 10))
    private val range1111 = PatchDateRange(LocalDate.of(2026, 11, 12), null)

    // 이름 표를 그대로 옮겨 적는다. 정의(PatchStatsAggregations)와 따로 적어 정의가 틀리면 어긋나게 한다.
    private val resultTable =
        PatchStatsTable(
            name = "brawler_battle_result_stats",
            keyColumns = listOf("tier_range", "event_brawlstars_id", "brawler_brawlstars_id"),
            countColumns = listOf("victory_count", "defeat_count", "draw_count", "total_count", "star_player_count"),
        )
    private val rankTable =
        PatchStatsTable(
            name = "brawler_battle_rank_stats",
            keyColumns = listOf("tier_range", "event_brawlstars_id", "brawler_brawlstars_id"),
            countColumns = (1..10).map { "rank${it}_count" } + "total_count",
        )
    private val enemyTable =
        PatchStatsTable(
            name = "brawler_enemy_battle_result_stats",
            keyColumns = listOf("tier_range", "brawler_brawlstars_id", "enemy_brawler_brawlstars_id"),
            countColumns = listOf("victory_count", "defeat_count", "draw_count", "total_count"),
        )
    private val pairTable =
        PatchStatsTable(
            name = "brawler_pair_battle_result_stats",
            keyColumns = listOf("tier_range", "brawler_brawlstars_id", "pair_brawler_brawlstars_id"),
            countColumns = listOf("victory_count", "defeat_count", "draw_count", "total_count"),
        )
    private val trioTable =
        PatchStatsTable(
            name = "brawler_trio_battle_result_stats",
            keyColumns = listOf("tier_range", "brawler_brawlstars_id", "pair_brawler1_brawlstars_id", "pair_brawler2_brawlstars_id"),
            countColumns = listOf("victory_count", "defeat_count", "draw_count", "total_count"),
        )
    private val banTable =
        PatchStatsTable(
            name = "brawler_battle_ban_stats",
            keyColumns = listOf("tier_range", "event_brawlstars_id", "brawler_brawlstars_id"),
            countColumns = listOf("battle_count", "total_count"),
        )

    private val savedResults = mutableListOf<StatsResultBattle>()
    private val savedRanks = mutableListOf<StatsRankBattle>()
    private var battleKeySeq = 0

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `체크포인트 뒤의 전투만 더한다`() {
        // given
        val (patch1103, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 4))
        saveResult(LocalDate.of(2026, 11, 8))
        saveResult(LocalDate.of(2026, 11, 13))
        val firstCap = saveResult(LocalDate.of(2026, 11, 15))
        task().execute(aggregations.brawlerBattleResult)
        saveResult(LocalDate.of(2026, 11, 9))
        val secondCap = saveResult(LocalDate.of(2026, 11, 16))

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        assertThat(firstCap.id).isLessThan(secondCap.id)
        assertThat(resultCheckpointOf(patch1103).lastReadBattleId).isEqualTo(secondCap.id)
        assertThat(resultCheckpointOf(patch1111).lastReadBattleId).isEqualTo(secondCap.id)
        assertThat(assertResultStats(patch1103, range1103)).isNotEmpty
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty
    }

    @Test
    fun `두 번 돌려도 숫자가 같다`() {
        // given
        val (patch1103, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 4))
        saveResult(LocalDate.of(2026, 11, 13))
        saveResult(LocalDate.of(2026, 11, 14))
        task().execute(aggregations.brawlerBattleResult)
        val first1103 = resultStatsOf(patch1103)
        val first1111 = resultStatsOf(patch1111)

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        assertThat(first1103).isNotEmpty
        assertThat(first1111).isNotEmpty
        assertThat(resultStatsOf(patch1103)).isEqualTo(first1103)
        assertThat(resultStatsOf(patch1111)).isEqualTo(first1111)
        assertResultStats(patch1103, range1103)
        assertResultStats(patch1111, range1111)
    }

    @Test
    fun `저장 단위에서 끊겨도 다음 실행이 이어서 한다`() {
        // given
        val (patch1103, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        val battles = (0 until 10).map { saveResult(LocalDate.of(2026, 11, 12 + it % 5)) }
        val failingReader = FailingOnPageBattleReader(resultReader, failingPage = 3)
        val failingAggregation =
            aggregations.brawlerBattleResult.let {
                PatchStatsAggregation(
                    statsType = it.statsType,
                    jobName = it.jobName,
                    table = it.table,
                    reader = failingReader,
                    createAggregator = it.createAggregator,
                )
            }
        assertThatThrownBy { task().execute(failingAggregation) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("3 번째 쪽")
        val stopped = resultCheckpointOf(patch1111)
        assertThat(stopped.lastReadBattleId).isEqualTo(battles[3].id)
        assertThat(stopped.version).isEqualTo(1L)
        assertResultStats(patch1111, range1111)

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        val resumed = resultCheckpointOf(patch1111)
        assertThat(resumed.lastReadBattleId).isEqualTo(battles.last().id)
        assertThat(resumed.version).isEqualTo(3L)
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty
        assertThat(resultCheckpointOrNull(patch1103)).isNull()
    }

    @Test
    fun `팀원 행이 빠진 전투를 만나면 실패하고 체크포인트가 그 전투를 넘지 않는다`() {
        val (_, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        val before = (0 until 4).map { saveResult(LocalDate.of(2026, 11, 12 + it)) }
        val missing =
            support.saveResultBattleWithoutRows(
                threeVsThree(
                    collectorTeam = List(3) { 1500 },
                    enemies = List(3) { 2100 },
                    battleKey = "k${++battleKeySeq}",
                    battleAt = noonOf(LocalDate.of(2026, 11, 14)),
                ),
                defaultCreatedAt,
            )
        saveResult(LocalDate.of(2026, 11, 15))

        assertThatThrownBy { task().execute(aggregations.brawlerBattleResult) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("stats_result_battle_team_player")
            .hasMessageContaining("battleId=${missing.id}")
        val checkpoint = resultCheckpointOf(patch1111)
        assertThat(checkpoint.lastReadBattleId).isEqualTo(before.last().id)
        assertThat(checkpoint.lastReadBattleId).isLessThan(missing.id)
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty
    }

    @Test
    fun `새 전투가 없어도 체크포인트가 상한 id 로 오른다`() {
        // given
        val (patch1103, _) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 4))
        saveResult(LocalDate.of(2026, 11, 13))
        task().execute(aggregations.brawlerBattleResult)
        val before = resultStatsOf(patch1103)
        val outOfRange = saveResult(LocalDate.of(2026, 11, 14))

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        val checkpoint = resultCheckpointOf(patch1103)
        assertThat(checkpoint.lastReadBattleId).isEqualTo(outOfRange.id)
        assertThat(checkpoint.version).isEqualTo(2L)
        assertThat(before).isNotEmpty
        assertThat(resultStatsOf(patch1103)).isEqualTo(before)
        assertResultStats(patch1103, range1103)
    }

    @Test
    fun `패치 당일의 전투는 어느 패치에도 들어가지 않는다`() {
        // given
        val (patch1103, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 4))
        val patchDay = saveResult(LocalDate.of(2026, 11, 11), trophies = 2500)
        saveResult(LocalDate.of(2026, 11, 13))

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        assertThat(resultCheckpointOf(patch1103).lastReadBattleId).isGreaterThan(patchDay.id)
        assertThat(resultCheckpointOf(patch1111).lastReadBattleId).isGreaterThan(patchDay.id)
        assertThat(assertResultStats(patch1103, range1103)).isNotEmpty
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty
    }

    @Test
    fun `늦게 들어온 전투는 지난 패치에 들어간다`() {
        // given
        val (patch1103, _) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 4))
        saveResult(LocalDate.of(2026, 11, 13))
        task().execute(aggregations.brawlerBattleResult)
        val late = saveResult(LocalDate.of(2026, 11, 10), trophies = 2500)
        saveResult(LocalDate.of(2026, 11, 14))

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        assertThat(resultCheckpointOf(patch1103).lastReadBattleId).isGreaterThan(late.id)
        assertThat(assertResultStats(patch1103, range1103)).isNotEmpty
    }

    @Test
    fun `가장 이른 패치보다 앞선 날짜의 전투는 집계하지 않는다`() {
        // given
        val (patch1103, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 2), trophies = 2500)
        saveResult(LocalDate.of(2026, 11, 5))
        saveResult(LocalDate.of(2026, 11, 13))

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        assertThat(assertResultStats(patch1103, range1103)).isNotEmpty
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty
    }

    @Test
    fun `범위의 첫 날이 원본에 없으면 줄을 만들지 않는다`() {
        // given
        val (patch1103, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 6))
        saveResult(LocalDate.of(2026, 11, 13))

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        assertThat(resultCheckpointOrNull(patch1103)).isNull()
        assertThat(resultStatsOf(patch1103)).isEmpty()
        assertThat(resultCheckpointOf(patch1111).appliedStartDate).isEqualTo(range1111.startDate)
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty
    }

    @Test
    fun `범위의 첫 날이 원본에 없어 줄을 만들지 않으면 warn 로그를 남긴다`() {
        // given
        val (patch1103) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 6))
        saveResult(LocalDate.of(2026, 11, 13))

        // when
        val warnings = warningsOf { task().execute(aggregations.brawlerBattleResult) }

        // then
        assertThat(warnings).hasSize(1)
        assertThat(warnings.single()).contains(
            "statsType=BRAWLER_BATTLE_RESULT",
            "patchId=$patch1103",
            "dateRange=$range1103",
            "earliestBattleDate=2026-11-06",
        )
    }

    @Test
    fun `범위가 비었거나 아직 오지 않아 줄을 만들지 않으면 warn 로그를 남기지 않는다`() {
        // given
        // 11-11 은 다음 날이 패치일이라 범위가 비었고, 11-20 은 범위의 첫 날(11-21)이 아직 오지 않았다
        val (_, patch1111, _, patch1120) =
            savePatches(
                LocalDate.of(2026, 11, 3),
                LocalDate.of(2026, 11, 11),
                LocalDate.of(2026, 11, 12),
                LocalDate.of(2026, 11, 20),
            )
        saveResult(LocalDate.of(2026, 11, 4))
        saveResult(LocalDate.of(2026, 11, 13))

        // when
        val warnings = warningsOf { task().execute(aggregations.brawlerBattleResult) }

        // then
        assertThat(warnings).isEmpty()
        assertThat(resultCheckpointOrNull(patch1111)).isNull()
        assertThat(resultCheckpointOrNull(patch1120)).isNull()
    }

    @Test
    fun `범위에 오늘까지의 날짜가 없으면 줄을 만들지 않는다`() {
        // given
        val (patch1103, patch1111, patch1120) =
            savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11), LocalDate.of(2026, 11, 20))
        saveResult(LocalDate.of(2026, 11, 4))
        saveResult(LocalDate.of(2026, 11, 13))

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        assertThat(resultCheckpointOrNull(patch1120)).isNull()
        assertThat(resultCheckpointOf(patch1103).lastReadBattleId).isPositive
        val checkpoint1111 = resultCheckpointOf(patch1111)
        assertThat(checkpoint1111.appliedEndDate).isEqualTo(LocalDate.of(2026, 11, 19))
        assertThat(assertResultStats(patch1111, PatchDateRange(range1111.startDate, LocalDate.of(2026, 11, 19)))).isNotEmpty
    }

    @Test
    fun `저장된 지 10분이 안 된 전투는 다음 실행으로 미룬다`() {
        // given
        val (_, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 4))
        val old = saveResult(LocalDate.of(2026, 11, 13))
        val fresh = saveResult(date = LocalDate.of(2026, 11, 14), createdAt = now.minus(Duration.ofMinutes(5)), trophies = 2500)

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        assertThat(resultCheckpointOf(patch1111).lastReadBattleId).isEqualTo(old.id)
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty

        // when
        task(Clock.fixed(now.plus(Duration.ofMinutes(20)), KOREA_ZONE)).execute(aggregations.brawlerBattleResult)

        // then
        assertThat(resultCheckpointOf(patch1111).lastReadBattleId).isEqualTo(fresh.id)
        assertResultStats(patch1111, range1111)
    }

    @Test
    fun `상한 id 가 없으면 읽지 않고 체크포인트를 그대로 둔다`() {
        // given
        val (patch1103, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 4))
        saveResult(LocalDate.of(2026, 11, 13))
        task().execute(aggregations.brawlerBattleResult)
        val before1103 = resultCheckpointOf(patch1103)
        val before1111 = resultCheckpointOf(patch1111)
        saveResult(LocalDate.of(2026, 11, 14))

        // when
        task(Clock.fixed(now.plus(Duration.ofDays(9)), KOREA_ZONE)).execute(aggregations.brawlerBattleResult)

        // then
        listOf(before1103 to resultCheckpointOf(patch1103), before1111 to resultCheckpointOf(patch1111)).forEach { (before, after) ->
            assertThat(after.lastReadBattleId).isEqualTo(before.lastReadBattleId)
            assertThat(after.version).isEqualTo(before.version)
            assertThat(after.lastBattleAt).isEqualTo(before.lastBattleAt)
        }
        assertResultStats(patch1111, range1111)
    }

    @Test
    fun `상한 id 가 체크포인트보다 작으면 읽지 않고 체크포인트를 내리지 않는다`() {
        // given
        val (patch1103, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 4))
        val cap = saveResult(LocalDate.of(2026, 11, 13))
        task().execute(aggregations.brawlerBattleResult)
        val raised = cap.id + 100
        jdbcTemplate.update(
            "update stats_checkpoint set last_read_battle_id = ? where stats_checkpoint_id = ?",
            raised,
            resultCheckpointOf(patch1111).id,
        )
        val before = resultCheckpointOf(patch1111)
        val statsBefore = resultStatsOf(patch1111)

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        val after = resultCheckpointOf(patch1111)
        assertThat(after.lastReadBattleId).isEqualTo(raised)
        assertThat(after.version).isEqualTo(before.version)
        assertThat(statsBefore).isNotEmpty
        assertThat(resultStatsOf(patch1111)).isEqualTo(statsBefore)
        assertThat(resultCheckpointOf(patch1103).lastReadBattleId).isEqualTo(cap.id)
    }

    @Test
    fun `맞추기 뒤에도 적용한 범위가 지금의 범위와 다르면 실패하고 아무것도 바꾸지 않는다`() {
        // given
        val (patch1103, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 4))
        saveResult(LocalDate.of(2026, 11, 13))
        task().execute(aggregations.brawlerBattleResult)
        patchJpaRepository.save(
            patchJpaRepository.findById(patch1111).orElseThrow().apply { update(LocalDate.of(2026, 11, 12), "") },
        )
        saveResult(LocalDate.of(2026, 11, 14))
        val checkpointsBefore = listOf(patch1103, patch1111).map { resultCheckpointOf(it).snapshot() }
        val statsBefore = listOf(patch1103, patch1111).map { resultStatsOf(it) }
        val idleAligner = mockk<PatchStatsRangeAligner>(relaxUnitFun = true)

        // when & then
        assertThatThrownBy { task(rangeAligner = idleAligner).execute(aggregations.brawlerBattleResult) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("statsType=BRAWLER_BATTLE_RESULT")
            .hasMessageContaining("patchId=$patch1103")
        assertThat(listOf(patch1103, patch1111).map { resultCheckpointOf(it).snapshot() }).isEqualTo(checkpointsBefore)
        assertThat(listOf(patch1103, patch1111).map { resultStatsOf(it) }).isEqualTo(statsBefore)
    }

    @Test
    fun `임시 체크포인트와 임시 줄이 있어도 평소 실행은 건드리지 않는다`() {
        // given
        val (patch1111) = savePatches(LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 12))
        saveResult(LocalDate.of(2026, 11, 13))
        task().execute(aggregations.brawlerBattleResult)
        saveStaging(patch1111, range1111)
        val stagingCheckpointBefore = stagingCheckpointOf(patch1111).snapshot()
        val stagingStatsBefore = resultStatsOf(StagingPatchId.of(patch1111))
        saveResult(LocalDate.of(2026, 11, 14))

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        assertThat(stagingCheckpointOf(patch1111).snapshot()).isEqualTo(stagingCheckpointBefore)
        assertThat(stagingStatsBefore).isNotEmpty
        assertThat(resultStatsOf(StagingPatchId.of(patch1111))).isEqualTo(stagingStatsBefore)
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty
    }

    @Test
    fun `임시 체크포인트가 있어도 범위 맞추기가 진짜 줄만 맞춘다`() {
        // given
        val (patch1111) = savePatches(LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 12))
        saveResult(LocalDate.of(2026, 11, 13))
        saveResult(LocalDate.of(2026, 11, 15))
        task().execute(aggregations.brawlerBattleResult)
        saveStaging(patch1111, range1111)
        val stagingCheckpointBefore = stagingCheckpointOf(patch1111).snapshot()
        val stagingStatsBefore = resultStatsOf(StagingPatchId.of(patch1111))
        savePatches(LocalDate.of(2026, 11, 14))

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        assertThat(assertResultStats(patch1111, PatchDateRange(LocalDate.of(2026, 11, 12), LocalDate.of(2026, 11, 13)))).isNotEmpty
        assertThat(stagingCheckpointOf(patch1111).snapshot()).isEqualTo(stagingCheckpointBefore)
        assertThat(resultStatsOf(StagingPatchId.of(patch1111))).isEqualTo(stagingStatsBefore)
    }

    @Test
    fun `패치가 지워지면 그 패치의 임시 줄과 임시 체크포인트도 지운다`() {
        // given
        val (patch1111) = savePatches(LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 12))
        saveResult(LocalDate.of(2026, 11, 13))
        task().execute(aggregations.brawlerBattleResult)
        saveStaging(patch1111, range1111)
        assertThat(resultStatsOf(patch1111)).isNotEmpty
        assertThat(resultStatsOf(StagingPatchId.of(patch1111))).isNotEmpty
        patchJpaRepository.deleteById(patch1111)

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        assertThat(checkpointJpaRepository.findAllByStatsType(StatsType.BRAWLER_BATTLE_RESULT)).isEmpty()
        assertThat(resultStatsOf(patch1111)).isEmpty()
        assertThat(resultStatsOf(StagingPatchId.of(patch1111))).isEmpty()
    }

    @Test
    fun `실행 도중에 시각이 흘러도 시작할 때의 오늘과 상한으로 판단한다`() {
        // given
        val (_, patch1111, patch1120) =
            savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11), LocalDate.of(2026, 11, 20))
        saveResult(LocalDate.of(2026, 11, 4))
        val old = saveResult(LocalDate.of(2026, 11, 13))
        val late =
            saveResult(
                date = LocalDate.of(2026, 11, 19),
                createdAt = OffsetDateTime.parse("2026-11-20T23:55:00+09:00").toInstant(),
                trophies = 2500,
            )
        val clock =
            SteppingClock(
                first = OffsetDateTime.parse("2026-11-20T23:59:00+09:00").toInstant(),
                rest = OffsetDateTime.parse("2026-11-21T00:21:00+09:00").toInstant(),
            )

        // when
        task(clock).execute(aggregations.brawlerBattleResult)

        // then
        assertThat(resultCheckpointOrNull(patch1120)).isNull()
        val checkpoint1111 = resultCheckpointOf(patch1111)
        assertThat(checkpoint1111.lastReadBattleId).isEqualTo(old.id)
        assertThat(checkpoint1111.lastReadBattleId).isLessThan(late.id)
        assertThat(assertResultStats(patch1111, PatchDateRange(range1111.startDate, LocalDate.of(2026, 11, 19)))).isNotEmpty
    }

    @Test
    fun `더한 전투의 가장 늦은 일시가 최근 전투 일시가 된다`() {
        // given
        val (_, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        val latest = OffsetDateTime.parse("2026-11-17T21:30:00+09:00").toInstant()
        saveResult(LocalDate.of(2026, 11, 13))
        saveResult(LocalDate.of(2026, 11, 17), battleAt = latest)
        saveResult(LocalDate.of(2026, 11, 14))
        saveResult(LocalDate.of(2026, 11, 15))
        saveResult(LocalDate.of(2026, 11, 12))
        saveResult(LocalDate.of(2026, 11, 16))

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        val checkpoint = resultCheckpointOf(patch1111)
        assertThat(checkpoint.version).isEqualTo(2L)
        assertThat(checkpoint.lastBattleAt).isEqualTo(latest)
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty
    }

    @Test
    fun `새 전투가 없으면 최근 전투 일시는 그대로다`() {
        // given
        val (patch1103, _) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        val battle1104 = saveResult(LocalDate.of(2026, 11, 4))
        saveResult(LocalDate.of(2026, 11, 13))
        task().execute(aggregations.brawlerBattleResult)
        assertThat(resultCheckpointOf(patch1103).lastBattleAt).isEqualTo(battle1104.battleAt)
        saveResult(LocalDate.of(2026, 11, 14))

        // when
        task().execute(aggregations.brawlerBattleResult)

        // then
        val checkpoint = resultCheckpointOf(patch1103)
        assertThat(checkpoint.version).isEqualTo(2L)
        assertThat(checkpoint.lastBattleAt).isEqualTo(battle1104.battleAt)
    }

    @Test
    fun `여섯 유형이 각각 자기 테이블에 쓴다`() {
        // given
        val (patch1103, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 4))
        saveRank(LocalDate.of(2026, 11, 4), battleRank = 1)
        saveRankedBan(LocalDate.of(2026, 11, 5))
        saveResult(date = LocalDate.of(2026, 11, 6), result = BattleResult.DEFEAT.code, trophies = 2500)
        saveRank(LocalDate.of(2026, 11, 7), battleRank = 3)
        saveResult(LocalDate.of(2026, 11, 13))
        saveRank(date = LocalDate.of(2026, 11, 13), battleRank = 2, trophies = 2500)
        saveRankedBan(LocalDate.of(2026, 11, 14))
        saveResult(LocalDate.of(2026, 11, 15), result = BattleResult.DRAW.code)
        saveRank(LocalDate.of(2026, 11, 15), battleRank = 10)

        // when
        task().execute(aggregations.brawlerBattleResult)
        task().execute(aggregations.brawlerBattleRank)
        task().execute(aggregations.brawlerEnemyBattleResult)
        task().execute(aggregations.brawlerPairBattleResult)
        task().execute(aggregations.brawlerTrioBattleResult)
        task().execute(aggregations.brawlerBattleBan)

        // then
        listOf(patch1103 to range1103, patch1111 to range1111).forEach { (patchId, range) ->
            assertTable(
                statsType = StatsType.BRAWLER_BATTLE_RESULT,
                table = resultTable,
                aggregator = BrawlerBattleResultPatchStatsAggregator(),
                saved = savedResults,
                patchId = patchId,
                range = range,
            )
            assertTable(
                statsType = StatsType.BRAWLER_BATTLE_RANK,
                table = rankTable,
                aggregator = BrawlerBattleRankPatchStatsAggregator(),
                saved = savedRanks,
                patchId = patchId,
                range = range,
            )
            assertTable(
                statsType = StatsType.BRAWLER_ENEMY_BATTLE_RESULT,
                table = enemyTable,
                aggregator = BrawlerEnemyBattleResultPatchStatsAggregator(),
                saved = savedResults,
                patchId = patchId,
                range = range,
            )
            assertTable(
                statsType = StatsType.BRAWLER_PAIR_BATTLE_RESULT,
                table = pairTable,
                aggregator = BrawlerPairBattleResultPatchStatsAggregator(),
                saved = savedResults,
                patchId = patchId,
                range = range,
            )
            assertTable(
                statsType = StatsType.BRAWLER_TRIO_BATTLE_RESULT,
                table = trioTable,
                aggregator = BrawlerTrioBattleResultPatchStatsAggregator(),
                saved = savedResults,
                patchId = patchId,
                range = range,
            )
            assertTable(
                statsType = StatsType.BRAWLER_BATTLE_BAN,
                table = banTable,
                aggregator = BrawlerBattleBanPatchStatsAggregator(),
                saved = savedResults,
                patchId = patchId,
                range = range,
            )
        }
        assertThat(checkpointOf(StatsType.BRAWLER_BATTLE_RANK, patch1111).lastReadBattleId).isEqualTo(savedRanks.last().id)
        assertThat(checkpointOf(StatsType.BRAWLER_TRIO_BATTLE_RESULT, patch1111).lastReadBattleId).isEqualTo(savedResults.last().id)
    }

    @Test
    fun `문서 행과 팀원 행이 섞여 있어도 통계는 전투를 한 번씩 센다`() {
        val (_, patch1111) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        (12..15).forEach { day ->
            val date = LocalDate.of(2026, 11, day)
            saveResult(date, asDocument = true)
            saveResult(date)
            saveRank(date = date, battleRank = 2, asDocument = true)
            saveRank(date, battleRank = 2)
            saveRankedBan(date, asDocument = true)
            saveRankedBan(date)
        }

        task().execute(aggregations.brawlerBattleResult)
        task().execute(aggregations.brawlerBattleRank)
        task().execute(aggregations.brawlerEnemyBattleResult)
        task().execute(aggregations.brawlerPairBattleResult)
        task().execute(aggregations.brawlerTrioBattleResult)
        task().execute(aggregations.brawlerBattleBan)

        assertTable(
            statsType = StatsType.BRAWLER_BATTLE_RESULT,
            table = resultTable,
            aggregator = BrawlerBattleResultPatchStatsAggregator(),
            saved = savedResults,
            patchId = patch1111,
            range = range1111,
        )
        assertTable(
            statsType = StatsType.BRAWLER_BATTLE_RANK,
            table = rankTable,
            aggregator = BrawlerBattleRankPatchStatsAggregator(),
            saved = savedRanks,
            patchId = patch1111,
            range = range1111,
        )
        assertTable(
            statsType = StatsType.BRAWLER_ENEMY_BATTLE_RESULT,
            table = enemyTable,
            aggregator = BrawlerEnemyBattleResultPatchStatsAggregator(),
            saved = savedResults,
            patchId = patch1111,
            range = range1111,
        )
        assertTable(
            statsType = StatsType.BRAWLER_PAIR_BATTLE_RESULT,
            table = pairTable,
            aggregator = BrawlerPairBattleResultPatchStatsAggregator(),
            saved = savedResults,
            patchId = patch1111,
            range = range1111,
        )
        assertTable(
            statsType = StatsType.BRAWLER_TRIO_BATTLE_RESULT,
            table = trioTable,
            aggregator = BrawlerTrioBattleResultPatchStatsAggregator(),
            saved = savedResults,
            patchId = patch1111,
            range = range1111,
        )
        assertTable(
            statsType = StatsType.BRAWLER_BATTLE_BAN,
            table = banTable,
            aggregator = BrawlerBattleBanPatchStatsAggregator(),
            saved = savedResults,
            patchId = patch1111,
            range = range1111,
        )
        assertThat(
            support
                .statsOf(
                    tableName = banTable.name,
                    keyColumns = banTable.keyColumns,
                    countColumns = banTable.countColumns,
                    brawlStarsPatchId = patch1111,
                ).values
                .sumOf {
                    it[0]
                },
        ).isEqualTo(4L * 6)
        assertThat(savedResults.filter { it.type != BattleType.SOLO_RANKED.code }).hasSize(8)
        val collectorRows = resultStatsOf(patch1111).filterKeys { it[2] == "1" && it[0].startsWith("TROPHY") }
        assertThat(collectorRows).isNotEmpty
        assertThat(collectorRows.values.map { it[3] }).containsOnly(8L)
    }

    @Test
    fun `2인은 X 를 브롤러 컬럼에, 짝을 짝 컬럼에 쓴다`() {
        // given: 수집자 팀은 브롤러 1(1000)·2(2500)·3(3000) 이다. 티어 구간은 X 본인 트로피로 정해
        // (3, 1) 과 (1, 3) 의 줄이 다르므로, 정의의 두 컬럼이 맞바뀌면 따로 적은 pairTable 로 읽은 값이 어긋난다.
        val (patch1103, _) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 4), collectorTeam = listOf(1000, 2500, 3000))
        // 상한 id 는 최근 8일의 원본에서 찾으므로 그 안의 전투를 하나 둔다(11-11 패치로 간다).
        saveResult(LocalDate.of(2026, 11, 13))

        // when
        task().execute(aggregations.brawlerPairBattleResult)

        // then
        val actual =
            assertStats(
                statsType = StatsType.BRAWLER_PAIR_BATTLE_RESULT,
                table = pairTable,
                aggregator = BrawlerPairBattleResultPatchStatsAggregator(),
                saved = savedResults,
                patchId = patch1103,
                range = range1103,
            )
        assertThat(actual.pairTiersOf(brawler = 3, pairBrawler = 1))
            .containsExactlyInAnyOrder(
                "TROPHY_1000_PLUS",
                "TROPHY_1500_PLUS",
                "TROPHY_2000_PLUS",
                "TROPHY_2500_PLUS",
                "TROPHY_3000_PLUS",
            )
        assertThat(actual.pairTiersOf(brawler = 1, pairBrawler = 3)).containsExactly("TROPHY_1000_PLUS")
    }

    @Test
    fun `3인은 X 를 브롤러 컬럼에, 짝 둘을 작은 id 부터 짝1·짝2 컬럼에 쓴다`() {
        // given: 수집자 팀은 브롤러 1(1000)·2(2500)·3(3000) 이다. 티어 구간은 X 본인 트로피로 정해
        // (3, 1, 2) 와 (1, 2, 3) 의 줄이 다르고 짝은 작은 id 가 짝1 이므로, 정의의 컬럼이 맞바뀌면(브롤러와 짝1, 또는 짝1 과 짝2)
        // 따로 적은 trioTable 로 읽은 값이 어긋난다.
        val (patch1103, _) = savePatches(LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 11))
        saveResult(LocalDate.of(2026, 11, 4), collectorTeam = listOf(1000, 2500, 3000))
        // 상한 id 는 최근 8일의 원본에서 찾으므로 그 안의 전투를 하나 둔다(11-11 패치로 간다).
        saveResult(LocalDate.of(2026, 11, 13))

        // when
        task().execute(aggregations.brawlerTrioBattleResult)

        // then
        val actual =
            assertStats(
                statsType = StatsType.BRAWLER_TRIO_BATTLE_RESULT,
                table = trioTable,
                aggregator = BrawlerTrioBattleResultPatchStatsAggregator(),
                saved = savedResults,
                patchId = patch1103,
                range = range1103,
            )
        assertThat(actual.trioTiersOf(brawler = 3, pairBrawler1 = 1, pairBrawler2 = 2))
            .containsExactlyInAnyOrder(
                "TROPHY_1000_PLUS",
                "TROPHY_1500_PLUS",
                "TROPHY_2000_PLUS",
                "TROPHY_2500_PLUS",
                "TROPHY_3000_PLUS",
            )
        assertThat(actual.trioTiersOf(brawler = 1, pairBrawler1 = 2, pairBrawler2 = 3)).containsExactly("TROPHY_1000_PLUS")
    }

    /** 2인 통계에서 (브롤러, 짝) 줄의 티어 구간들. 키는 pairTable 의 컬럼 순서(티어 구간, 브롤러, 짝)다. */
    private fun Map<List<String>, List<Long>>.pairTiersOf(
        brawler: Long,
        pairBrawler: Long,
    ): List<String> = keys.filter { it[1] == brawler.toString() && it[2] == pairBrawler.toString() }.map { it[0] }

    /** 3인 통계에서 (브롤러, 짝1, 짝2) 줄의 티어 구간들. 키는 trioTable 의 컬럼 순서(티어 구간, 브롤러, 짝1, 짝2)다. */
    private fun Map<List<String>, List<Long>>.trioTiersOf(
        brawler: Long,
        pairBrawler1: Long,
        pairBrawler2: Long,
    ): List<String> =
        keys
            .filter { it[1] == brawler.toString() && it[2] == pairBrawler1.toString() && it[3] == pairBrawler2.toString() }
            .map { it[0] }

    /** [assertStats] 에 더해 통계 줄이 실제로 있는지(빈 것끼리 같아 통과하지 않는지) 본다. */
    private fun <TBattle : StatsBattle> assertTable(
        statsType: StatsType,
        table: PatchStatsTable,
        aggregator: PatchStatsAggregator<TBattle>,
        saved: List<TBattle>,
        patchId: Long,
        range: PatchDateRange,
    ) {
        val actual =
            assertStats(statsType = statsType, table = table, aggregator = aggregator, saved = saved, patchId = patchId, range = range)
        assertThat(actual).describedAs("${table.name} patch=$patchId").isNotEmpty
    }

    private fun task(
        clock: Clock = Clock.fixed(now, KOREA_ZONE),
        rangeAligner: PatchStatsRangeAligner = this.rangeAligner,
    ): PatchStatsTask =
        PatchStatsTask(
            patchJpaRepository = patchJpaRepository,
            checkpointJpaRepository = checkpointJpaRepository,
            entityManager = entityManager,
            writer = writer,
            rangeAligner = rangeAligner,
            alertManager = mockk(relaxUnitFun = true),
            clock = clock,
            checkpointBattleCount = 4,
        )

    /** 1인 승률 통계가 "범위 안이고 id 가 체크포인트 이하"인 저장한 전투를 처음부터 집계한 값과 같은지 보고, 통계를 준다. */
    private fun assertResultStats(
        patchId: Long,
        range: PatchDateRange,
    ): Map<List<String>, List<Long>> =
        assertStats(
            statsType = StatsType.BRAWLER_BATTLE_RESULT,
            table = resultTable,
            aggregator = BrawlerBattleResultPatchStatsAggregator(),
            saved = savedResults,
            patchId = patchId,
            range = range,
        )

    private fun <TBattle : StatsBattle> assertStats(
        statsType: StatsType,
        table: PatchStatsTable,
        aggregator: PatchStatsAggregator<TBattle>,
        saved: List<TBattle>,
        patchId: Long,
        range: PatchDateRange,
    ): Map<List<String>, List<Long>> {
        val checkpoint = checkpointOf(statsType, patchId)
        assertThat(PatchDateRange(checkpoint.appliedStartDate, checkpoint.appliedEndDate)).isEqualTo(range)
        val battles = saved.filter { range.contains(it.battleDate) && it.id <= checkpoint.lastReadBattleId }
        val actual =
            support.statsOf(
                tableName = table.name,
                keyColumns = table.keyColumns,
                countColumns = table.countColumns,
                brawlStarsPatchId = patchId,
            )
        assertThat(actual).describedAs("${table.name} patch=$patchId").isEqualTo(support.expectedOf(aggregator, battles))
        return actual
    }

    private fun resultStatsOf(patchId: Long): Map<List<String>, List<Long>> =
        support.statsOf(
            tableName = resultTable.name,
            keyColumns = resultTable.keyColumns,
            countColumns = resultTable.countColumns,
            brawlStarsPatchId = patchId,
        )

    private fun StatsCheckpointEntity.snapshot() = listOf(id, lastReadBattleId, appliedStartDate, appliedEndDate, lastBattleAt, version)

    private fun resultCheckpointOf(patchId: Long): StatsCheckpointEntity = checkpointOf(StatsType.BRAWLER_BATTLE_RESULT, patchId)

    private fun stagingCheckpointOf(patchId: Long): StatsCheckpointEntity = resultCheckpointOf(StagingPatchId.of(patchId))

    /** 재집계가 쌓다 만 모양으로, 1인 승률 통계에 임시 체크포인트와 임시 줄 하나를 둔다. */
    private fun saveStaging(
        patchId: Long,
        range: PatchDateRange,
    ) {
        val stagingPatchId = StagingPatchId.of(patchId)
        writer.createCheckpoint(statsType = StatsType.BRAWLER_BATTLE_RESULT, brawlStarsPatchId = stagingPatchId, dateRange = range)
        val checkpoint = stagingCheckpointOf(patchId)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = stagingPatchId,
            checkpoint =
                StatsCheckpointUpdate(
                    checkpointId = checkpoint.id!!,
                    version = checkpoint.version,
                    lastReadBattleId = savedResults.first().id,
                    appliedStartDate = range.startDate,
                    appliedEndDate = range.endDate,
                    lastBattleAt = savedResults.first().battleAt,
                ),
            counts = sequenceOf(PatchStatsCount(listOf("TROPHY_1000_PLUS", 1L, 1L), listOf(1L, 0L, 0L, 1L, 0L))),
        )
    }

    private fun resultCheckpointOrNull(patchId: Long): StatsCheckpointEntity? =
        checkpointJpaRepository.findAllByStatsType(StatsType.BRAWLER_BATTLE_RESULT).find { it.brawlStarsPatchId == patchId }

    private fun checkpointOf(
        statsType: StatsType,
        patchId: Long,
    ): StatsCheckpointEntity = checkpointJpaRepository.findAllByStatsType(statsType).single { it.brawlStarsPatchId == patchId }

    /** [action] 동안 [PatchStatsTask] 가 남긴 warn 로그의 메시지. */
    private fun warningsOf(action: () -> Unit): List<String> {
        val taskLogger = LoggerFactory.getLogger(PatchStatsTask::class.java) as Logger
        val logAppender = ListAppender<ILoggingEvent>().apply { start() }
        taskLogger.addAppender(logAppender)
        try {
            action()
        } finally {
            taskLogger.detachAppender(logAppender)
        }
        return logAppender.list.filter { it.level == Level.WARN }.map { it.formattedMessage }
    }

    private fun savePatches(vararg patchDates: LocalDate): List<Long> =
        patchDates.map { patchJpaRepository.save(BrawlStarsPatchEntity(it, "")).id!! }

    private fun saveResult(
        date: LocalDate,
        createdAt: Instant = defaultCreatedAt,
        trophies: Int = 1500,
        result: String = BattleResult.VICTORY.code,
        battleAt: Instant = noonOf(date),
        collectorTeam: List<Int> = List(3) { trophies },
        asDocument: Boolean = false,
    ): StatsResultBattle {
        check(battleAt.atZone(KOREA_ZONE).toLocalDate() == date)
        val battle =
            threeVsThree(
                collectorTeam = collectorTeam,
                enemies = List(3) { 2100 },
                result = result,
                battleKey = "k${++battleKeySeq}",
                battleAt = battleAt,
            )
        val saved = if (asDocument) support.saveResultBattleAsDocument(battle, createdAt) else support.saveResultBattle(battle, createdAt)
        return saved.also { savedResults.add(it) }
    }

    private fun saveRank(
        date: LocalDate,
        battleRank: Int,
        trophies: Int = 1500,
        asDocument: Boolean = false,
    ): StatsRankBattle {
        val battle =
            showdown(
                modeType = CollectionEventModeType.SOLO_SHOWDOWN,
                teamTrophies = listOf(listOf(trophies)) + List(9) { listOf(2100) },
                battleRank = battleRank,
                battleKey = "k${++battleKeySeq}",
                battleAt = noonOf(date),
            )
        val saved =
            if (asDocument) support.saveRankBattleAsDocument(battle, defaultCreatedAt) else support.saveRankBattle(battle, defaultCreatedAt)
        return saved.also { savedRanks.add(it) }
    }

    /** 여섯 명 모두 신화인 경쟁전. 문서 행에는 밴을 담을 수 없어 문서로 저장할 때는 밴 없이 저장한다. */
    private fun saveRankedBan(
        date: LocalDate,
        asDocument: Boolean = false,
    ): StatsResultBattle {
        val battle =
            rankedThreeVsThree(
                ranks = List(6) { RankedRank.MYTHIC_1.value },
                bans = if (asDocument) List(6) { null } else listOf(100L, 101L, 102L, 103L, 104L, 105L),
                battleKey = "k${++battleKeySeq}",
                battleAt = noonOf(date),
            )
        val saved =
            if (asDocument) {
                support.saveResultBattleAsDocument(battle, defaultCreatedAt)
            } else {
                support.saveResultBattle(battle, defaultCreatedAt)
            }
        return saved.also { savedResults.add(it) }
    }

    private fun noonOf(date: LocalDate): Instant = OffsetDateTime.parse("${date}T12:00:00+09:00").toInstant()

    /** 진짜 읽기를 감싸, failingPage 번째 쪽(1부터, 모든 read 호출을 통틀어 센다)을 넘기기 전에 실패한다. */
    private class FailingOnPageBattleReader<TBattle : StatsBattle>(
        private val delegate: StatsBattleReader<TBattle>,
        private val failingPage: Int,
    ) : StatsBattleReader<TBattle> by delegate {
        private var page = 0

        override fun read(
            dateRange: PatchDateRange,
            afterBattleId: Long,
            battleIdCap: Long,
            consume: (List<TBattle>) -> Unit,
        ) {
            delegate.read(dateRange = dateRange, afterBattleId = afterBattleId, battleIdCap = battleIdCap) { battles ->
                check(++page != failingPage) { "$failingPage 번째 쪽에서 끊는다" }
                consume(battles)
            }
        }
    }

    /** 처음 부를 때는 first, 그 뒤로는 rest 를 준다. */
    private class SteppingClock(
        private val first: Instant,
        private val rest: Instant,
    ) : Clock() {
        private var called = false

        override fun getZone(): ZoneId = KOREA_ZONE

        override fun withZone(zone: ZoneId): Clock = this

        override fun instant(): Instant =
            if (called) {
                rest
            } else {
                called = true
                first
            }
    }
}
