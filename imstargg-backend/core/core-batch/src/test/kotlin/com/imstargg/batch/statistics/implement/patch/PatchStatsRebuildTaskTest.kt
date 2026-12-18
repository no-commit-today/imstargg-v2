package com.imstargg.batch.statistics.implement.patch

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.domain.StatsBattle
import com.imstargg.batch.statistics.domain.StatsRankBattle
import com.imstargg.batch.statistics.domain.StatsResultBattle
import com.imstargg.batch.statistics.domain.patch.BrawlerBattleRankPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.BrawlerBattleResultPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.PatchDateRange
import com.imstargg.batch.statistics.domain.patch.PatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.PatchStatsCount
import com.imstargg.batch.statistics.domain.patch.PatchStatsTable
import com.imstargg.batch.statistics.domain.patch.StagingPatchId
import com.imstargg.batch.statistics.domain.patch.StatsCheckpointUpdate
import com.imstargg.batch.statistics.domain.showdown
import com.imstargg.batch.statistics.domain.threeVsThree
import com.imstargg.batch.statistics.implement.StatsBattleAssembler
import com.imstargg.batch.statistics.job.patch.PatchStatsAggregations
import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.core.enums.StatsType
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.patch.BrawlStarsPatchEntity
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.StatsCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.support.datetime.KOREA_ZONE
import io.mockk.every
import io.mockk.mockk
import io.mockk.spyk
import io.mockk.verify
import jakarta.persistence.EntityManager
import jakarta.persistence.EntityManagerFactory
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.PlatformTransactionManager
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime

class PatchStatsRebuildTaskTest(
    entityManagerFactory: EntityManagerFactory,
    private val jdbcTemplate: JdbcTemplate,
    resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val patchJpaRepository: BrawlStarsPatchJpaRepository,
    private val checkpointJpaRepository: StatsCheckpointJpaRepository,
    private val entityManager: EntityManager,
    private val txManager: PlatformTransactionManager,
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
    private val patchDate1103 = LocalDate.of(2026, 11, 3)
    private val patchDate1111 = LocalDate.of(2026, 11, 11)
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

    /** 진짜 전투에서 나올 수 없는 키의 한 줄. 앞선 시도나 끼어든 재집계가 쌓아 둔 임시 줄로 쓴다. */
    private val foreignCounts = listOf(PatchStatsCount(listOf("TROPHY_1000_PLUS", 999_999L, 999_999L), listOf(1L, 0L, 0L, 1L, 0L)))

    private val savedResults = mutableListOf<StatsResultBattle>()
    private val savedRanks = mutableListOf<StatsRankBattle>()
    private var battleKeySeq = 0

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `같은 규칙으로 재집계하면 통계와 체크포인트 자리가 그대로다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        val statsBefore = resultStatsOf(patch1111)
        val before = resultCheckpointOf(patch1111)

        // when
        val swapped = sut().execute(aggregations.brawlerBattleResult, patchDate1111)

        // then
        assertThat(swapped).isTrue
        assertThat(statsBefore).isNotEmpty
        assertThat(resultStatsOf(patch1111)).isEqualTo(statsBefore)
        val after = resultCheckpointOf(patch1111)
        assertThat(after.id).isEqualTo(before.id)
        assertThat(after.lastReadBattleId).isEqualTo(before.lastReadBattleId)
        assertThat(after.appliedStartDate).isEqualTo(before.appliedStartDate)
        assertThat(after.appliedEndDate).isEqualTo(before.appliedEndDate)
        assertThat(after.lastBattleAt).isEqualTo(before.lastBattleAt)
        assertThat(after.version).isEqualTo(before.version + 1)
        assertResultStats(patch1111, range1111)
        assertNoStaging(patch1111)
    }

    @Test
    fun `다른 규칙의 집계기로 재집계하면 새 규칙의 값만 남는다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        assertThat(tierRangesOf(patch1111)).contains("TROPHY_2000_PLUS")

        // when
        val swapped = sut().execute(trophy1000OnlyAggregation(), patchDate1111)

        // then
        assertThat(swapped).isTrue
        assertThat(assertResultStats(patchId = patch1111, range = range1111, aggregator = Trophy1000OnlyAggregator())).isNotEmpty
        assertThat(tierRangesOf(patch1111)).doesNotContain("TROPHY_2000_PLUS")
        assertNoStaging(patch1111)
    }

    @Test
    fun `옛 규칙에 없던 구간의 줄이 재집계로 생긴다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(trophy1000OnlyAggregation())
        assertThat(tierRangesOf(patch1111)).containsOnly("TROPHY_1000_PLUS")

        // when
        val swapped = sut().execute(aggregations.brawlerBattleResult, patchDate1111)

        // then
        assertThat(swapped).isTrue
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty
        assertThat(tierRangesOf(patch1111)).contains("TROPHY_2000_PLUS")
        assertNoStaging(patch1111)
    }

    @Test
    fun `쌓는 도중에 평소 잡이 새 전투를 더해도 재집계가 읽은 자리까지의 값으로 바꾼다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        val cap = resultCheckpointOf(patch1111).lastReadBattleId
        lateinit var added: StatsResultBattle
        var regularLastReadBattleId = 0L
        val hooked =
            hookedAggregation(aggregations.brawlerBattleResult, page = 2) {
                added = saveResult(LocalDate.of(2026, 11, 17))
                regularTask().execute(aggregations.brawlerBattleResult)
                regularLastReadBattleId = resultCheckpointOf(patch1111).lastReadBattleId
            }

        // when
        val swapped = sut().execute(hooked, patchDate1111)

        // then
        assertThat(swapped).isTrue
        assertThat(added.id).isGreaterThan(cap)
        assertThat(regularLastReadBattleId).isEqualTo(added.id)
        assertThat(resultCheckpointOf(patch1111).lastReadBattleId).isEqualTo(cap)
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty
        assertNoStaging(patch1111)

        // when
        regularTask().execute(aggregations.brawlerBattleResult)

        // then
        assertThat(resultCheckpointOf(patch1111).lastReadBattleId).isEqualTo(added.id)
        assertResultStats(patch1111, range1111)
    }

    @Test
    fun `교체 직전에 평소 잡이 체크포인트를 고치면 다시 시도해 바꾼다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        val cap = resultCheckpointOf(patch1111).lastReadBattleId
        val spiedWriter = spyk(writer)
        var regularRan = false
        every {
            spiedWriter.swapStaging(
                table = any(),
                brawlStarsPatchId = any(),
                checkpoint = any(),
                stagingCheckpointId = any(),
                stagingVersion = any(),
            )
        } answers {
            if (!regularRan) {
                regularRan = true
                saveResult(LocalDate.of(2026, 11, 17))
                regularTask().execute(aggregations.brawlerBattleResult)
            }
            callOriginal()
        }

        // when
        val swapped = sut(spiedWriter).execute(aggregations.brawlerBattleResult, patchDate1111)

        // then
        assertThat(swapped).isTrue
        verify(exactly = 2) {
            spiedWriter.swapStaging(
                table = any(),
                brawlStarsPatchId = any(),
                checkpoint = any(),
                stagingCheckpointId = any(),
                stagingVersion = any(),
            )
        }
        assertThat(resultCheckpointOf(patch1111).lastReadBattleId).isEqualTo(cap)
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty
        assertNoStaging(patch1111)
    }

    @Test
    fun `교체가 정한 횟수만큼 실패하면 실패한다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        val checkpointBefore = resultCheckpointOf(patch1111).snapshot()
        val statsBefore = resultStatsOf(patch1111)
        val spiedWriter = spyk(writer)
        every {
            spiedWriter.swapStaging(
                table = any(),
                brawlStarsPatchId = any(),
                checkpoint = any(),
                stagingCheckpointId = any(),
                stagingVersion = any(),
            )
        } returns false

        // when & then
        assertThatThrownBy { sut(spiedWriter).execute(aggregations.brawlerBattleResult, patchDate1111) }
            .isInstanceOf(IllegalStateException::class.java)
        verify(exactly = 5) {
            spiedWriter.swapStaging(
                table = any(),
                brawlStarsPatchId = any(),
                checkpoint = any(),
                stagingCheckpointId = any(),
                stagingVersion = any(),
            )
        }
        assertThat(resultCheckpointOf(patch1111).snapshot()).isEqualTo(checkpointBefore)
        assertThat(statsBefore).isNotEmpty
        assertThat(resultStatsOf(patch1111)).isEqualTo(statsBefore)
    }

    @Test
    fun `쌓는 도중에 적용한 범위가 바뀌면 실패하고 진짜 줄이 그대로다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        var checkpointLeft: List<Any?> = emptyList()
        var statsLeft: Map<List<String>, List<Long>> = emptyMap()
        val hooked =
            hookedAggregation(aggregations.brawlerBattleResult, page = 2) {
                savePatches(LocalDate.of(2026, 11, 14))
                regularTask().execute(aggregations.brawlerBattleResult)
                checkpointLeft = resultCheckpointOf(patch1111).snapshot()
                statsLeft = resultStatsOf(patch1111)
            }

        // when & then
        assertThatThrownBy { sut().execute(hooked, patchDate1111) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("적용한 범위가 바뀌었다")
        assertThat(resultCheckpointOf(patch1111).appliedEndDate).isEqualTo(LocalDate.of(2026, 11, 13))
        assertThat(resultCheckpointOf(patch1111).snapshot()).isEqualTo(checkpointLeft)
        assertThat(statsLeft).isNotEmpty
        assertThat(resultStatsOf(patch1111)).isEqualTo(statsLeft)
    }

    @Test
    fun `쌓는 도중에 범위 첫 날의 원본이 지워지면 실패하고 진짜 줄이 그대로다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        val checkpointBefore = resultCheckpointOf(patch1111).snapshot()
        val statsBefore = resultStatsOf(patch1111)
        val hooked = hookedAggregation(aggregations.brawlerBattleResult, page = 2) { deleteResultBattlesUntil(range1111.startDate) }

        // when & then
        assertThatThrownBy { sut().execute(hooked, patchDate1111) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("원본")
        assertThat(resultReader.findEarliestBattleDate()).isAfter(range1111.startDate)
        assertThat(resultCheckpointOf(patch1111).snapshot()).isEqualTo(checkpointBefore)
        assertThat(statsBefore).isNotEmpty
        assertThat(resultStatsOf(patch1111)).isEqualTo(statsBefore)
    }

    @Test
    fun `앞선 시도의 임시 줄은 지워지고 결과에 섞이지 않는다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        val statsBefore = resultStatsOf(patch1111)
        saveStaging(patch1111)
        assertThat(resultStatsOf(StagingPatchId.of(patch1111))).isNotEmpty

        // when
        val swapped = sut().execute(aggregations.brawlerBattleResult, patchDate1111)

        // then
        assertThat(swapped).isTrue
        assertThat(assertResultStats(patch1111, range1111)).isEqualTo(statsBefore)
        assertNoStaging(patch1111)
    }

    @Test
    fun `같은 대상의 재집계가 겹치면 앞의 실행이 실패한다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        var innerSwapped = false
        val hooked =
            hookedAggregation(aggregations.brawlerBattleResult, page = 2) {
                innerSwapped = sut().execute(aggregations.brawlerBattleResult, patchDate1111)
            }

        // when & then
        assertThatThrownBy { sut().execute(hooked, patchDate1111) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("수정 번호")
        assertThat(innerSwapped).isTrue
        assertThat(assertResultStats(patch1111, range1111)).isNotEmpty
        assertNoStaging(patch1111)
    }

    @Test
    fun `자리를 잡는 사이에 다른 재집계가 임시 체크포인트를 만들었으면 실패하고 그 재집계의 임시 줄을 지우지 않는다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        val checkpointBefore = resultCheckpointOf(patch1111).snapshot()
        val statsBefore = resultStatsOf(patch1111)
        val stagingPatchId = StagingPatchId.of(patch1111)
        val spiedWriter = spyk(writer)
        var intruded = false
        every { spiedWriter.createCheckpoint(statsType = any(), brawlStarsPatchId = stagingPatchId, dateRange = any()) } answers {
            if (!intruded) {
                intruded = true
                saveStaging(patch1111)
            }
            callOriginal()
        }

        // when & then
        assertThatThrownBy { sut(spiedWriter).execute(aggregations.brawlerBattleResult, patchDate1111) }
            .isInstanceOf(DataIntegrityViolationException::class.java)
        assertThat(intruded).isTrue
        val intruder = stagingCheckpointOf(patch1111)
        assertThat(intruder.lastReadBattleId).isEqualTo(savedResults.first().id)
        assertThat(intruder.version).isEqualTo(1L)
        assertThat(resultStatsOf(stagingPatchId)).isEqualTo(foreignStats())
        assertThat(resultCheckpointOf(patch1111).snapshot()).isEqualTo(checkpointBefore)
        assertThat(resultStatsOf(patch1111)).isEqualTo(statsBefore)
    }

    @Test
    fun `임시 줄을 비우기 직전에 다른 재집계가 임시 체크포인트를 갈아 치웠으면 실패하고 그 재집계의 임시 줄을 지우지 않는다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        val checkpointBefore = resultCheckpointOf(patch1111).snapshot()
        val statsBefore = resultStatsOf(patch1111)
        val stagingPatchId = StagingPatchId.of(patch1111)
        val spiedWriter = spyk(writer)
        var replacedId: Long? = null
        var intruderId: Long? = null
        every { spiedWriter.deleteStaging(table = any(), stagingPatchId = any(), checkpoint = any()) } answers {
            if (replacedId == null) {
                val mine = stagingCheckpointOf(patch1111).id!!
                replacedId = mine
                writer.deleteStagingCheckpoint(mine)
                saveStaging(patch1111)
                intruderId = stagingCheckpointOf(patch1111).id!!
            }
            callOriginal()
        }

        // when & then
        assertThatThrownBy { sut(spiedWriter).execute(aggregations.brawlerBattleResult, patchDate1111) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("수정 번호")
        assertThat(intruderId).isNotNull.isNotEqualTo(replacedId)
        val intruder = stagingCheckpointOf(patch1111)
        assertThat(intruder.id).isEqualTo(intruderId)
        assertThat(intruder.lastReadBattleId).isEqualTo(savedResults.first().id)
        assertThat(intruder.version).isEqualTo(1L)
        assertThat(resultStatsOf(stagingPatchId)).isEqualTo(foreignStats())
        assertThat(resultCheckpointOf(patch1111).snapshot()).isEqualTo(checkpointBefore)
        assertThat(resultStatsOf(patch1111)).isEqualTo(statsBefore)
    }

    @Test
    fun `진짜 체크포인트가 없는 유형은 건너뛴다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        val resultStatsBefore = resultStatsOf(patch1111)

        // when
        val swapped = sut().execute(aggregations.brawlerEnemyBattleResult, patchDate1111)

        // then
        assertThat(swapped).isFalse
        assertThat(checkpointJpaRepository.findAllByStatsType(StatsType.BRAWLER_ENEMY_BATTLE_RESULT)).isEmpty()
        assertThat(enemyStatsOf(patch1111)).isEmpty()
        assertThat(enemyStatsOf(StagingPatchId.of(patch1111))).isEmpty()
        assertThat(resultStatsBefore).isNotEmpty
        assertThat(resultStatsOf(patch1111)).isEqualTo(resultStatsBefore)
    }

    @Test
    fun `건너뛸 때도 앞선 시도의 임시 줄은 지운다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        saveStaging(patch1111)
        assertThat(resultStatsOf(StagingPatchId.of(patch1111))).isNotEmpty

        // when
        val swapped = sut().execute(aggregations.brawlerBattleResult, patchDate1111)

        // then
        assertThat(swapped).isFalse
        assertThat(checkpointJpaRepository.findAllByStatsType(StatsType.BRAWLER_BATTLE_RESULT)).isEmpty()
        assertThat(resultStatsOf(patch1111)).isEmpty()
        assertThat(resultStatsOf(StagingPatchId.of(patch1111))).isEmpty()
    }

    @Test
    fun `없는 패치일이면 실패한다`() {
        // given
        savePatches(patchDate1111)
        saveResults()

        // when & then
        assertThatThrownBy { sut().execute(aggregations.brawlerBattleResult, LocalDate.of(2026, 11, 3)) }
            .isInstanceOf(IllegalArgumentException::class.java)
            .hasMessageContaining("2026-11-03")
        assertThat(checkpointJpaRepository.findAll()).isEmpty()
    }

    @Test
    fun `패치일이 아닌 날짜면 실패한다`() {
        // given
        savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)

        // when & then
        assertThatThrownBy { sut().execute(aggregations.brawlerBattleResult, LocalDate.of(2026, 11, 13)) }
            .isInstanceOf(IllegalArgumentException::class.java)
            .hasMessageContaining("2026-11-13")
    }

    @Test
    fun `범위의 첫 날이 원본에 없으면 거절한다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResults()
        regularTask().execute(aggregations.brawlerBattleResult)
        val checkpointBefore = resultCheckpointOf(patch1111).snapshot()
        val statsBefore = resultStatsOf(patch1111)
        deleteResultBattlesUntil(range1111.startDate)

        // when & then
        assertThatThrownBy { sut().execute(aggregations.brawlerBattleResult, patchDate1111) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("원본")
        assertThat(resultCheckpointOf(patch1111).snapshot()).isEqualTo(checkpointBefore)
        assertThat(statsBefore).isNotEmpty
        assertThat(resultStatsOf(patch1111)).isEqualTo(statsBefore)
        assertThat(resultStatsOf(StagingPatchId.of(patch1111))).isEmpty()
        val staging = stagingCheckpointOf(patch1111)
        assertThat(staging.lastReadBattleId).isZero
        assertThat(staging.version).isEqualTo(1L)
    }

    @Test
    fun `체크포인트가 0 이면 통계 줄 없이 끝난다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveResult(patchDate1111)
        saveResult(LocalDate.of(2026, 11, 13))
        writer.createCheckpoint(statsType = StatsType.BRAWLER_BATTLE_RESULT, brawlStarsPatchId = patch1111, dateRange = range1111)

        // when
        val swapped = sut().execute(aggregations.brawlerBattleResult, patchDate1111)

        // then
        assertThat(swapped).isTrue
        assertThat(resultStatsOf(patch1111)).isEmpty()
        val checkpoint = resultCheckpointOf(patch1111)
        assertThat(checkpoint.lastReadBattleId).isZero
        assertThat(checkpoint.lastBattleAt).isNull()
        assertThat(checkpoint.version).isEqualTo(1L)
        assertNoStaging(patch1111)
    }

    @Test
    fun `전투가 없는 패치는 통계 줄 없이 체크포인트 자리를 지킨다`() {
        // given: 상한 id 는 최근 8일의 원본에서 찾으므로, 평소 실행의 시각을 11-12 로 당겨 11-03 범위의 전투로 상한을 잡는다.
        val (patch1103, patch1111) = savePatches(patchDate1103, patchDate1111)
        val earlyNow = OffsetDateTime.parse("2026-11-12T10:00:00+09:00").toInstant()
        val earlyCreatedAt = earlyNow.minus(Duration.ofHours(1))
        listOf(4, 6, 8, 10).forEach { saveResult(LocalDate.of(2026, 11, it), createdAt = earlyCreatedAt) }
        regularTask(Clock.fixed(earlyNow, KOREA_ZONE)).execute(aggregations.brawlerBattleResult)
        val before = resultCheckpointOf(patch1111)
        assertThat(before.lastReadBattleId).isPositive
        assertThat(resultStatsOf(patch1103)).isNotEmpty

        // when
        val swapped = sut().execute(aggregations.brawlerBattleResult, patchDate1111)

        // then
        assertThat(swapped).isTrue
        assertThat(resultStatsOf(patch1111)).isEmpty()
        val after = resultCheckpointOf(patch1111)
        assertThat(after.lastReadBattleId).isEqualTo(before.lastReadBattleId)
        assertThat(after.appliedStartDate).isEqualTo(before.appliedStartDate)
        assertThat(after.appliedEndDate).isEqualTo(before.appliedEndDate)
        assertNoStaging(patch1111)
    }

    @Test
    fun `닫힌 패치는 끝 날짜 뒤의 전투를 넣지 않는다`() {
        // given
        val (patch1103, patch1111) = savePatches(patchDate1103, patchDate1111)
        listOf(4, 13, 6, 14, 9, 15, 10, 16).forEach { saveResult(LocalDate.of(2026, 11, it)) }
        regularTask().execute(aggregations.brawlerBattleResult)
        val stats1111Before = resultStatsOf(patch1111)

        // when
        val swapped = sut().execute(aggregations.brawlerBattleResult, patchDate1103)

        // then
        assertThat(swapped).isTrue
        assertThat(assertResultStats(patch1103, range1103)).isNotEmpty
        assertThat(resultStatsOf(patch1111)).isEqualTo(stats1111Before)
        assertNoStaging(patch1103)
    }

    @Test
    fun `순위형 유형도 재집계한다`() {
        // given
        val (patch1111) = savePatches(patchDate1111)
        saveRank(LocalDate.of(2026, 11, 12), battleRank = 1)
        saveRank(LocalDate.of(2026, 11, 13), battleRank = 3)
        saveRank(date = LocalDate.of(2026, 11, 14), battleRank = 2, trophies = 2500)
        saveRank(LocalDate.of(2026, 11, 15), battleRank = 10)
        saveRank(LocalDate.of(2026, 11, 16), battleRank = 5)
        regularTask().execute(aggregations.brawlerBattleRank)
        val before = checkpointOf(StatsType.BRAWLER_BATTLE_RANK, patch1111)

        // when
        val swapped = sut().execute(aggregations.brawlerBattleRank, patchDate1111)

        // then
        assertThat(swapped).isTrue
        assertThat(checkpointOf(StatsType.BRAWLER_BATTLE_RANK, patch1111).lastReadBattleId).isEqualTo(before.lastReadBattleId)
        val actual =
            assertStats(
                statsType = StatsType.BRAWLER_BATTLE_RANK,
                table = rankTable,
                aggregator = BrawlerBattleRankPatchStatsAggregator(),
                saved = savedRanks,
                patchId = patch1111,
                range = range1111,
            )
        assertThat(actual).isNotEmpty
        assertThat(
            support.statsOf(
                tableName = rankTable.name,
                keyColumns = rankTable.keyColumns,
                countColumns = rankTable.countColumns,
                brawlStarsPatchId = StagingPatchId.of(patch1111),
            ),
        ).isEmpty()
        assertThat(
            checkpointJpaRepository
                .findAllByStatsType(
                    StatsType.BRAWLER_BATTLE_RANK,
                ).filter { StagingPatchId.isStaging(it.brawlStarsPatchId) },
        ).isEmpty()
    }

    private fun sut(writer: PatchStatsWriter = this.writer): PatchStatsRebuildTask =
        PatchStatsRebuildTask(
            patchJpaRepository = patchJpaRepository,
            checkpointJpaRepository = checkpointJpaRepository,
            txManager = txManager,
            writer = writer,
            checkpointBattleCount = 4,
            swapAttemptCountCap = 5,
            swapAttemptInterval = Duration.ZERO,
        )

    private fun regularTask(clock: Clock = Clock.fixed(now, KOREA_ZONE)): PatchStatsTask =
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

    /** 패치 11-11 범위에 전투 일곱 건을 둔다. 쪽 크기 2 로 네 쪽이고, 저장이 두 번(넷째 전투를 읽은 쪽에서 한 번, 끝에서 한 번) 일어난다. 앞의 두 건이 범위의 첫 날이다. */
    private fun saveResults() {
        saveResult(LocalDate.of(2026, 11, 12))
        saveResult(LocalDate.of(2026, 11, 12), trophies = 2500)
        saveResult(LocalDate.of(2026, 11, 13), result = BattleResult.DEFEAT.code)
        saveResult(LocalDate.of(2026, 11, 14), trophies = 3100)
        saveResult(LocalDate.of(2026, 11, 15))
        saveResult(LocalDate.of(2026, 11, 15), result = BattleResult.DRAW.code)
        saveResult(LocalDate.of(2026, 11, 16), trophies = 2500)
    }

    /** 표준 집계기에서 TROPHY_1000_PLUS 키만 남기는 테스트용 규칙. 나머지는 표준 정의 그대로다. */
    private fun trophy1000OnlyAggregation(): PatchStatsAggregation<StatsResultBattle> =
        aggregations.brawlerBattleResult.let {
            PatchStatsAggregation(
                statsType = it.statsType,
                jobName = it.jobName,
                table = it.table,
                reader = it.reader,
                createAggregator = ::Trophy1000OnlyAggregator,
            )
        }

    /** 읽기를 [OnPageBattleReader] 로 감싼 같은 정의. */
    private fun <TBattle : StatsBattle> hookedAggregation(
        aggregation: PatchStatsAggregation<TBattle>,
        page: Int,
        action: () -> Unit,
    ): PatchStatsAggregation<TBattle> =
        PatchStatsAggregation(
            statsType = aggregation.statsType,
            jobName = aggregation.jobName,
            table = aggregation.table,
            reader = OnPageBattleReader(delegate = aggregation.reader, page = page, action = action),
            createAggregator = aggregation.createAggregator,
        )

    /** 1인 승률 통계가 "범위 안이고 id 가 체크포인트 이하"인 저장한 전투를 처음부터 집계한 값과 같은지 보고, 통계를 준다. */
    private fun assertResultStats(
        patchId: Long,
        range: PatchDateRange,
        aggregator: PatchStatsAggregator<StatsResultBattle> = BrawlerBattleResultPatchStatsAggregator(),
    ): Map<List<String>, List<Long>> =
        assertStats(
            statsType = StatsType.BRAWLER_BATTLE_RESULT,
            table = resultTable,
            aggregator = aggregator,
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

    /** 1인 승률 통계에 임시 줄과 임시 체크포인트가 없다. */
    private fun assertNoStaging(patchId: Long) {
        assertThat(resultStatsOf(StagingPatchId.of(patchId))).isEmpty()
        assertThat(checkpointOrNull(StatsType.BRAWLER_BATTLE_RESULT, StagingPatchId.of(patchId))).isNull()
    }

    private fun tierRangesOf(patchId: Long): Set<String> = resultStatsOf(patchId).keys.map { it[0] }.toSet()

    private fun resultStatsOf(patchId: Long): Map<List<String>, List<Long>> =
        support.statsOf(
            tableName = resultTable.name,
            keyColumns = resultTable.keyColumns,
            countColumns = resultTable.countColumns,
            brawlStarsPatchId = patchId,
        )

    private fun enemyStatsOf(patchId: Long): Map<List<String>, List<Long>> =
        support.statsOf(
            tableName = enemyTable.name,
            keyColumns = enemyTable.keyColumns,
            countColumns = enemyTable.countColumns,
            brawlStarsPatchId = patchId,
        )

    private fun foreignStats(): Map<List<String>, List<Long>> =
        foreignCounts.associate { count ->
            count.keys.map { it.toString() } to
                count.counts
        }

    /**
     * 다른 재집계가 쌓다 만 모양으로, 1인 승률 통계에 임시 체크포인트를 만들고 [foreignCounts] 를 한 번 더한다(수정 번호 1).
     * 진짜 writer 로 쓴다.
     */
    private fun saveStaging(patchId: Long) {
        val stagingPatchId = StagingPatchId.of(patchId)
        writer.createCheckpoint(statsType = StatsType.BRAWLER_BATTLE_RESULT, brawlStarsPatchId = stagingPatchId, dateRange = range1111)
        val checkpoint = stagingCheckpointOf(patchId)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = stagingPatchId,
            checkpoint =
                StatsCheckpointUpdate(
                    checkpointId = checkpoint.id!!,
                    version = checkpoint.version,
                    lastReadBattleId = savedResults.first().id,
                    appliedStartDate = range1111.startDate,
                    appliedEndDate = range1111.endDate,
                    lastBattleAt = savedResults.first().battleAt,
                ),
            counts = foreignCounts.asSequence(),
        )
    }

    /** 원본 파티션 지우기처럼, 전투 날짜가 date 이하인 결과형 원본을 SQL 로 지운다. */
    private fun deleteResultBattlesUntil(date: LocalDate) {
        jdbcTemplate.update("delete from stats_result_battle_team_player where battle_date <= ?", date)
        jdbcTemplate.update("delete from stats_result_battle where battle_date <= ?", date)
    }

    private fun StatsCheckpointEntity.snapshot() = listOf(id, lastReadBattleId, appliedStartDate, appliedEndDate, lastBattleAt, version)

    private fun resultCheckpointOf(patchId: Long): StatsCheckpointEntity = checkpointOf(StatsType.BRAWLER_BATTLE_RESULT, patchId)

    private fun stagingCheckpointOf(patchId: Long): StatsCheckpointEntity = resultCheckpointOf(StagingPatchId.of(patchId))

    private fun checkpointOrNull(
        statsType: StatsType,
        patchId: Long,
    ): StatsCheckpointEntity? = checkpointJpaRepository.findAllByStatsType(statsType).find { it.brawlStarsPatchId == patchId }

    private fun checkpointOf(
        statsType: StatsType,
        patchId: Long,
    ): StatsCheckpointEntity = checkpointJpaRepository.findAllByStatsType(statsType).single { it.brawlStarsPatchId == patchId }

    private fun savePatches(vararg patchDates: LocalDate): List<Long> =
        patchDates.map { patchJpaRepository.save(BrawlStarsPatchEntity(it, "")).id!! }

    private fun saveResult(
        date: LocalDate,
        createdAt: Instant = defaultCreatedAt,
        trophies: Int = 1500,
        result: String = BattleResult.VICTORY.code,
    ): StatsResultBattle {
        val battle =
            threeVsThree(
                collectorTeam = List(3) { trophies },
                enemies = List(3) { 2100 },
                result = result,
                battleKey = "k${++battleKeySeq}",
                battleAt = noonOf(date),
            )
        return support.saveResultBattle(battle, createdAt).also { savedResults.add(it) }
    }

    private fun saveRank(
        date: LocalDate,
        battleRank: Int,
        trophies: Int = 1500,
    ): StatsRankBattle {
        val battle =
            showdown(
                modeType = CollectionEventModeType.SOLO_SHOWDOWN,
                teamTrophies = listOf(listOf(trophies)) + List(9) { listOf(2100) },
                battleRank = battleRank,
                battleKey = "k${++battleKeySeq}",
                battleAt = noonOf(date),
            )
        return support.saveRankBattle(battle, defaultCreatedAt).also { savedRanks.add(it) }
    }

    private fun noonOf(date: LocalDate): Instant = OffsetDateTime.parse("${date}T12:00:00+09:00").toInstant()

    /** 진짜 읽기를 감싸, page 번째 쪽(1부터, 모든 read 호출을 통틀어 센다)을 넘기기 전에 action 을 한 번 돌린다. */
    private class OnPageBattleReader<TBattle : StatsBattle>(
        private val delegate: StatsBattleReader<TBattle>,
        private val page: Int,
        private val action: () -> Unit,
    ) : StatsBattleReader<TBattle> by delegate {
        private var readPage = 0

        override fun read(
            dateRange: PatchDateRange,
            afterBattleId: Long,
            battleIdCap: Long,
            consume: (List<TBattle>) -> Unit,
        ) {
            delegate.read(dateRange = dateRange, afterBattleId = afterBattleId, battleIdCap = battleIdCap) { battles ->
                if (++readPage == page) action()
                consume(battles)
            }
        }
    }

    /** 표준 1인 승률 집계기에서 TROPHY_1000_PLUS 키의 줄만 남긴다. */
    private class Trophy1000OnlyAggregator : PatchStatsAggregator<StatsResultBattle> {
        private val delegate = BrawlerBattleResultPatchStatsAggregator()

        override fun aggregate(battle: StatsResultBattle) = delegate.aggregate(battle)

        override fun toCounts(): Sequence<PatchStatsCount> = delegate.toCounts().filter { it.keys[0] == "TROPHY_1000_PLUS" }
    }
}
