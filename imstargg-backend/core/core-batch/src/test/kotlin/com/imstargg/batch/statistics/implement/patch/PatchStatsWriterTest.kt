package com.imstargg.batch.statistics.implement.patch

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.domain.patch.PatchDateRange
import com.imstargg.batch.statistics.domain.patch.PatchStatsCount
import com.imstargg.batch.statistics.domain.patch.PatchStatsTable
import com.imstargg.batch.statistics.domain.patch.StagingPatchId
import com.imstargg.batch.statistics.domain.patch.StatsCheckpointUpdate
import com.imstargg.core.enums.StatsTierRange
import com.imstargg.core.enums.StatsType
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.statistics.StatsCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.time.LocalDate

class PatchStatsWriterTest(
    private val jdbcTemplate: JdbcTemplate,
    resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val writer: PatchStatsWriter,
    private val checkpointJpaRepository: StatsCheckpointJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val support =
        PatchStatsTestSupport(
            jdbcTemplate = jdbcTemplate,
            resultBattleJpaRepository = resultBattleJpaRepository,
            rankBattleJpaRepository = rankBattleJpaRepository,
        )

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

    private val patchId = 7L
    private val stagingPatchId = StagingPatchId.of(patchId)
    private val range = PatchDateRange(LocalDate.of(2026, 11, 4), LocalDate.of(2026, 11, 10))
    private val keyA = listOf<Any>(StatsTierRange.TROPHY_1000_PLUS.name, 15000001L, 16000001L)
    private val keyB = listOf<Any>(StatsTierRange.TROPHY_2000_PLUS.name, 15000001L, 16000002L)
    private val keyC = listOf<Any>(StatsTierRange.TROPHY_3000_PLUS.name, 15000001L, 16000003L)

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `없던 키는 넣고 있던 키는 더한다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
        )
        val lastBattleAt = Instant.parse("2026-11-09T03:04:05Z")

        // when
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint =
                StatsCheckpointUpdate(
                    checkpointId = checkpoint.id!!,
                    version = 1L,
                    lastReadBattleId = 200L,
                    appliedStartDate = LocalDate.of(2026, 11, 5),
                    appliedEndDate = LocalDate.of(2026, 11, 11),
                    lastBattleAt = lastBattleAt,
                ),
            counts = sequenceOf(count(keyA, 1, 0, 0, 1, 0), count(keyB, 0, 2, 0, 2, 0)),
        )

        // then
        assertThat(resultStats()).isEqualTo(
            mapOf(
                keyA.asStrings() to listOf(4L, 1L, 0L, 5L, 1L),
                keyB.asStrings() to listOf(0L, 2L, 0L, 2L, 0L),
            ),
        )
        val saved = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        assertThat(saved.lastReadBattleId).isEqualTo(200L)
        assertThat(saved.appliedStartDate).isEqualTo(LocalDate.of(2026, 11, 5))
        assertThat(saved.appliedEndDate).isEqualTo(LocalDate.of(2026, 11, 11))
        assertThat(saved.lastBattleAt).isEqualTo(lastBattleAt)
        assertThat(saved.version).isEqualTo(2L)
    }

    @Test
    fun `1인 순위는 순위별 컬럼에 더한다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RANK)
        writer.add(
            table = rankTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 10L),
            counts = sequenceOf(count(keyA, 1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 3)),
        )

        // when
        writer.add(
            table = rankTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint = checkpoint, lastReadBattleId = 20L, version = 1L),
            counts = sequenceOf(count(keyA, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 2)),
        )

        // then
        assertThat(rankStats()).isEqualTo(
            mapOf(keyA.asStrings() to listOf(1L, 1L, 2L, 0L, 0L, 0L, 0L, 0L, 0L, 1L, 5L)),
        )
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RANK).version).isEqualTo(2L)
    }

    @Test
    fun `수정 번호가 다르면 실패하고 통계 줄은 그대로다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
        )
        val statsBefore = resultStats()
        val checkpointBefore = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()

        // when & then
        assertThatThrownBy {
            writer.add(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint = checkpoint, lastReadBattleId = 200L, version = 0L),
                counts = sequenceOf(count(keyA, 1, 0, 0, 1, 0), count(keyB, 0, 2, 0, 2, 0)),
            )
        }.isInstanceOf(IllegalStateException::class.java)
        assertThat(resultStats()).isEqualTo(statsBefore)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()).isEqualTo(checkpointBefore)
    }

    @Test
    fun `빼면 값이 줄고 합이 0 이 된 줄은 지워진다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1), count(keyB, 0, 2, 0, 2, 0)),
        )

        // when
        writer.subtract(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint = checkpoint, lastReadBattleId = 150L, version = 1L),
            counts = sequenceOf(count(keyA, 1, 0, 0, 1, 0), count(keyB, 0, 2, 0, 2, 0)),
        )

        // then
        assertThat(resultStats()).isEqualTo(mapOf(keyA.asStrings() to listOf(2L, 1L, 0L, 3L, 1L)))
        val saved = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        assertThat(saved.lastReadBattleId).isEqualTo(150L)
        assertThat(saved.version).isEqualTo(2L)
    }

    @Test
    fun `뺄 줄이 없으면 실패하고 아무것도 바뀌지 않는다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
        )
        val statsBefore = resultStats()
        val checkpointBefore = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()

        // when & then
        assertThatThrownBy {
            writer.subtract(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint = checkpoint, lastReadBattleId = 150L, version = 1L),
                counts = sequenceOf(count(keyA, 1, 0, 0, 1, 0), count(keyC, 1, 0, 0, 1, 0)),
            )
        }.isInstanceOf(IllegalStateException::class.java)
        assertThat(resultStats()).isEqualTo(statsBefore)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()).isEqualTo(checkpointBefore)
    }

    @Test
    fun `빼면 음수가 되는 값이 있으면 실패하고 아무것도 바뀌지 않는다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1), count(keyB, 0, 2, 0, 2, 0)),
        )
        val statsBefore = resultStats()
        val checkpointBefore = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()

        // when & then
        assertThatThrownBy {
            writer.subtract(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint = checkpoint, lastReadBattleId = 150L, version = 1L),
                counts = sequenceOf(count(keyA, 1, 0, 0, 1, 0), count(keyB, 1, 0, 0, 1, 0)),
            )
        }.isInstanceOf(IllegalStateException::class.java)
        assertThat(resultStats()).isEqualTo(statsBefore)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()).isEqualTo(checkpointBefore)
    }

    @Test
    fun `마지막 날을 빼면 체크포인트 줄도 지워진다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1), count(keyB, 0, 2, 0, 2, 0)),
        )

        // when
        writer.subtractLast(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpointId = checkpoint.id!!,
            version = 1L,
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1), count(keyB, 0, 2, 0, 2, 0)),
        )

        // then
        assertThat(resultStats()).isEmpty()
        assertThat(checkpointJpaRepository.findAllByStatsType(StatsType.BRAWLER_BATTLE_RESULT)).isEmpty()
    }

    @Test
    fun `마지막 날을 뺀 뒤에 줄이 남으면 실패하고 아무것도 바뀌지 않는다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1), count(keyB, 0, 2, 0, 2, 0)),
        )
        val statsBefore = resultStats()
        val checkpointBefore = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()

        // when & then: keyA 는 0 이 되어 지워지지만 keyB 가 남는다
        assertThatThrownBy {
            writer.subtractLast(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpointId = checkpoint.id!!,
                version = 1L,
                counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
            )
        }.isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("remaining=1")
        assertThat(resultStats()).isEqualTo(statsBefore)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()).isEqualTo(checkpointBefore)
    }

    @Test
    fun `마지막 날을 뺄 때 수정 번호가 다르면 실패한다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
        )
        val statsBefore = resultStats()
        val checkpointBefore = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()

        // when & then
        assertThatThrownBy {
            writer.subtractLast(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpointId = checkpoint.id!!,
                version = 0L,
                counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
            )
        }.isInstanceOf(IllegalStateException::class.java)
        assertThat(resultStats()).isEqualTo(statsBefore)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()).isEqualTo(checkpointBefore)
    }

    @Test
    fun `마지막 날을 빼다 실패하면 체크포인트 줄이 남고 아무것도 바뀌지 않는다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
        )
        val statsBefore = resultStats()
        val checkpointBefore = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()

        // when & then: 체크포인트 줄은 지워진 뒤 없는 키(keyC)에서 실패한다
        assertThatThrownBy {
            writer.subtractLast(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpointId = checkpoint.id!!,
                version = 1L,
                counts = sequenceOf(count(keyA, 1, 0, 0, 1, 0), count(keyC, 1, 0, 0, 1, 0)),
            )
        }.isInstanceOf(IllegalStateException::class.java)
        assertThat(resultStats()).isEqualTo(statsBefore)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()).isEqualTo(checkpointBefore)
    }

    @Test
    fun `더하다 실패하면 체크포인트 줄도 되돌아가고 아무것도 바뀌지 않는다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
        )
        val statsBefore = resultStats()
        val checkpointBefore = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()

        // when & then: 체크포인트 갱신과 keyA 더하기는 된 뒤, 같은 새 키(keyB)를 두 번 넣다 유니크 위반으로 실패한다
        assertThatThrownBy {
            writer.add(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint = checkpoint, lastReadBattleId = 200L, version = 1L),
                counts = sequenceOf(count(keyA, 1, 0, 0, 1, 0), count(keyB, 0, 2, 0, 2, 0), count(keyB, 0, 2, 0, 2, 0)),
            )
        }.isInstanceOf(DuplicateKeyException::class.java)
        assertThat(resultStats()).isEqualTo(statsBefore)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()).isEqualTo(checkpointBefore)
    }

    @Test
    fun `같은 유형과 패치의 체크포인트 줄을 두 번 만들면 실패한다`() {
        // given
        writer.createCheckpoint(statsType = StatsType.BRAWLER_BATTLE_RESULT, brawlStarsPatchId = patchId, dateRange = range)

        // when & then
        assertThatThrownBy {
            writer.createCheckpoint(
                statsType = StatsType.BRAWLER_BATTLE_RESULT,
                brawlStarsPatchId = patchId,
                dateRange = range,
            )
        }.isInstanceOf(DataIntegrityViolationException::class.java)
        assertThat(checkpointJpaRepository.findAllByStatsType(StatsType.BRAWLER_BATTLE_RESULT)).hasSize(1)
    }

    @Test
    fun `체크포인트 줄을 처음 만들면 읽은 것이 없고 수정 번호가 0 이다`() {
        // when
        writer.createCheckpoint(statsType = StatsType.BRAWLER_BATTLE_RESULT, brawlStarsPatchId = patchId, dateRange = range)

        // then
        val saved = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        assertThat(saved.brawlStarsPatchId).isEqualTo(patchId)
        assertThat(saved.lastReadBattleId).isZero()
        assertThat(saved.appliedStartDate).isEqualTo(range.startDate)
        assertThat(saved.appliedEndDate).isEqualTo(range.endDate)
        assertThat(saved.lastBattleAt).isNull()
        assertThat(saved.version).isZero()
    }

    @Test
    fun `끝 날짜와 최근 전투 일시가 없어도 고친다`() {
        // given
        writer.createCheckpoint(
            statsType = StatsType.BRAWLER_BATTLE_RESULT,
            brawlStarsPatchId = patchId,
            dateRange = PatchDateRange(range.startDate, null),
        )
        val checkpoint = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)

        // when
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint =
                StatsCheckpointUpdate(
                    checkpointId = checkpoint.id!!,
                    version = 0L,
                    lastReadBattleId = 100L,
                    appliedStartDate = range.startDate,
                    appliedEndDate = null,
                    lastBattleAt = null,
                ),
            counts = emptySequence(),
        )

        // then
        val saved = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        assertThat(saved.lastReadBattleId).isEqualTo(100L)
        assertThat(saved.appliedEndDate).isNull()
        assertThat(saved.lastBattleAt).isNull()
        assertThat(saved.version).isEqualTo(1L)
    }

    @Test
    fun `패치를 지우면 그 패치의 통계 줄과 체크포인트 줄만 사라진다`() {
        // given
        val otherPatchId = 8L
        writer.createCheckpoint(statsType = StatsType.BRAWLER_BATTLE_RESULT, brawlStarsPatchId = patchId, dateRange = range)
        writer.createCheckpoint(
            statsType = StatsType.BRAWLER_BATTLE_RESULT,
            brawlStarsPatchId = otherPatchId,
            dateRange = PatchDateRange(range.endDate!!, null),
        )
        val checkpoints =
            checkpointJpaRepository
                .findAllByStatsType(StatsType.BRAWLER_BATTLE_RESULT)
                .associateBy { it.brawlStarsPatchId }
        val counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1), count(keyB, 0, 2, 0, 2, 0), count(keyC, 1, 0, 0, 1, 0))
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoints.getValue(patchId), 100L),
            counts = counts,
        )
        writer.add(
            table = resultTable,
            brawlStarsPatchId = otherPatchId,
            checkpoint = update(checkpoints.getValue(otherPatchId), 100L),
            counts = counts,
        )

        // when
        writer.deletePatch(table = resultTable, brawlStarsPatchId = patchId, checkpointId = checkpoints.getValue(patchId).id!!)

        // then
        assertThat(resultStats()).isEmpty()
        assertThat(resultStats(otherPatchId)).hasSize(3)
        assertThat(checkpointJpaRepository.findAllByStatsType(StatsType.BRAWLER_BATTLE_RESULT))
            .extracting<Long> { it.brawlStarsPatchId }
            .containsExactly(otherPatchId)
    }

    @Test
    fun `패치를 지우면 티어 구간 목록에 없는 값의 줄도 사라진다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
        )
        jdbcTemplate.update(
            "insert into brawler_battle_result_stats (brawlstars_patch_id, tier_range, event_brawlstars_id, brawler_brawlstars_id," +
                " victory_count, defeat_count, draw_count, total_count, star_player_count, created_at, updated_at)" +
                " values (?, 'NOT_A_TIER_RANGE', 15000001, 16000009, 1, 0, 0, 1, 0, current_timestamp, current_timestamp)",
            patchId,
        )
        assertThat(resultStats()).hasSize(2)

        // when
        writer.deletePatch(table = resultTable, brawlStarsPatchId = patchId, checkpointId = checkpoint.id!!)

        // then
        assertThat(resultStats()).isEmpty()
        assertThat(checkpointJpaRepository.findAllByStatsType(StatsType.BRAWLER_BATTLE_RESULT)).isEmpty()
    }

    @Test
    fun `한 묶음보다 많은 키도 모두 쓴다`() {
        // given: 넣기가 두 묶음에 걸치고, 다음 더하기에서 없던 키가 둘째 묶음의 중간에 온다
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        val keys = (1L..1002L).map { listOf<Any>(StatsTierRange.TROPHY_1000_PLUS.name, 15000001L, it) }
        val newKey = keys.last()
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint =
                update(
                    checkpoint,
                    100L,
                ),
            counts =
                keys.dropLast(1).asSequence().map {
                    count(it, 1, 0, 0, 1, 0)
                },
        )

        // when
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint = checkpoint, lastReadBattleId = 200L, version = 1L),
            counts = keys.asSequence().map { count(it, 1, 0, 0, 1, 0) },
        )

        // then
        val stats = resultStats()
        assertThat(stats).hasSize(1002)
        assertThat(stats.getValue(newKey.asStrings())).containsExactly(1L, 0L, 0L, 1L, 0L)
        assertThat(stats.filterKeys { it != newKey.asStrings() }.values)
            .hasSize(1001)
            .allSatisfy { assertThat(it).containsExactly(2L, 0L, 0L, 2L, 0L) }
    }

    @Test
    fun `더하기는 묶음마다 쓴다`() {
        // given: 한 묶음(1,000개)보다 하나 많은 값. 1,001번째를 꺼내는 순간의 줄 수를 쓰기의 트랜잭션 안에서 센다
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        val keys = keysOf(1L..1001L)
        var rowCountAtSecondChunk = -1
        val counts =
            sequence {
                keys.forEachIndexed { index, key ->
                    if (index == 1000) rowCountAtSecondChunk = resultRowCount()
                    yield(count(key, 1, 0, 0, 1, 0))
                }
            }.constrainOnce()

        // when
        val rowCount = writer.add(table = resultTable, brawlStarsPatchId = patchId, checkpoint = update(checkpoint, 100L), counts = counts)

        // then
        assertThat(rowCountAtSecondChunk).isEqualTo(1000)
        assertThat(rowCount).isEqualTo(1001)
        assertThat(resultStats()).hasSize(1001)
    }

    @Test
    fun `빼기는 묶음마다 쓴다`() {
        // given: 1,001번째를 꺼내는 순간에 이미 빠진 줄 수를 쓰기의 트랜잭션 안에서 센다
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        val keys = keysOf(1L..1001L)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(checkpoint, 100L),
            counts =
                keys.asSequence().map {
                    count(it, 2, 0, 0, 2, 0)
                },
        )
        var subtractedRowCountAtSecondChunk = -1
        val counts =
            sequence {
                keys.forEachIndexed { index, key ->
                    if (index == 1000) subtractedRowCountAtSecondChunk = resultRowCount("total_count = 1")
                    yield(count(key, 1, 0, 0, 1, 0))
                }
            }.constrainOnce()

        // when
        val rowCount =
            writer.subtract(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint = checkpoint, lastReadBattleId = 150L, version = 1L),
                counts = counts,
            )

        // then
        assertThat(subtractedRowCountAtSecondChunk).isEqualTo(1000)
        assertThat(rowCount).isEqualTo(1001)
        assertThat(resultStats().values)
            .hasSize(1001)
            .allSatisfy { assertThat(it).containsExactly(1L, 0L, 0L, 1L, 0L) }
    }

    @Test
    fun `없던 키의 묶음 다음에 있던 키의 묶음이 와도 끝 상태가 같다`() {
        // given: 첫 묶음(1 ~ 1000)은 모두 없던 키, 둘째 묶음(1001 ~ 1500)은 모두 있던 키다
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        val keys = keysOf(1L..1500L)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint =
                update(
                    checkpoint,
                    100L,
                ),
            counts =
                keys.drop(1000).asSequence().map {
                    count(it, 1, 0, 0, 1, 0)
                },
        )

        // when
        val rowCount =
            writer.add(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint = checkpoint, lastReadBattleId = 200L, version = 1L),
                counts = keys.asSequence().map { count(it, 1, 0, 0, 1, 0) },
            )

        // then
        val stats = resultStats()
        assertThat(rowCount).isEqualTo(1500)
        assertThat(stats).hasSize(1500)
        assertThat(keys.take(1000).map { stats.getValue(it.asStrings()) })
            .allSatisfy { assertThat(it).containsExactly(1L, 0L, 0L, 1L, 0L) }
        assertThat(keys.drop(1000).map { stats.getValue(it.asStrings()) })
            .allSatisfy { assertThat(it).containsExactly(2L, 0L, 0L, 2L, 0L) }
    }

    @Test
    fun `더하다 뒤 묶음에서 실패하면 앞 묶음에서 쓴 줄도 되돌아간다`() {
        // given: 1,001번째를 꺼낼 때 실패한다. 첫 묶음은 이미 넣은 뒤다
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        val checkpointBefore = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()
        val keys = keysOf(1L..1001L)
        var rowCountBeforeFailure = -1
        val counts =
            sequence {
                keys.forEachIndexed { index, key ->
                    if (index == 1000) {
                        rowCountBeforeFailure = resultRowCount()
                        error("뒤 묶음에서 실패")
                    }
                    yield(count(key, 1, 0, 0, 1, 0))
                }
            }

        // when & then
        assertThatThrownBy {
            writer.add(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint, 100L),
                counts = counts,
            )
        }.isInstanceOf(IllegalStateException::class.java)
            .hasMessage("뒤 묶음에서 실패")
        assertThat(rowCountBeforeFailure).isEqualTo(1000)
        assertThat(resultStats()).isEmpty()
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()).isEqualTo(checkpointBefore)
    }

    @Test
    fun `빼다 뒤 묶음에서 실패하면 앞 묶음에서 뺀 값도 되돌아간다`() {
        // given: 둘째 묶음의 하나뿐인 키(1001)가 테이블에 없다. 첫 묶음은 이미 뺀 뒤다
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        val keys = keysOf(1L..1001L)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint =
                update(
                    checkpoint,
                    100L,
                ),
            counts =
                keys.take(1000).asSequence().map {
                    count(it, 2, 0, 0, 2, 0)
                },
        )
        val statsBefore = resultStats()
        val checkpointBefore = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()

        // when & then
        assertThatThrownBy {
            writer.subtract(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint = checkpoint, lastReadBattleId = 150L, version = 1L),
                counts = keys.asSequence().map { count(it, 1, 0, 0, 1, 0) },
            )
        }.isInstanceOf(IllegalStateException::class.java)
        assertThat(resultStats()).isEqualTo(statsBefore)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT).snapshot()).isEqualTo(checkpointBefore)
    }

    @Test
    fun `받은 값이 없으면 체크포인트만 고치고 0 을 돌려준다`() {
        // given
        val checkpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)

        // when
        val rowCount =
            writer.add(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint, 100L),
                counts = emptySequence(),
            )

        // then
        assertThat(rowCount).isEqualTo(0)
        val saved = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT)
        assertThat(saved.lastReadBattleId).isEqualTo(100L)
        assertThat(saved.version).isEqualTo(1L)
        assertThat(resultStats()).isEmpty()
    }

    @Test
    fun `deleteStagingCheckpoint 는 임시 체크포인트 줄만 지운다`() {
        // given
        val realCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        val stagingCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)

        // when & then: 진짜 체크포인트의 id 로 부르면 아무것도 지워지지 않는다
        writer.deleteStagingCheckpoint(realCheckpoint.id!!)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)).isNotNull()
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)).isNotNull()

        // when & then: 임시 체크포인트의 id 로 부르면 임시 줄만 없어진다
        writer.deleteStagingCheckpoint(stagingCheckpoint.id!!)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)).isNotNull()
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)).isNull()
    }

    @Test
    fun `deleteStaging 은 임시 체크포인트를 올리고 임시 줄만 지운다`() {
        // given
        val realCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        val stagingCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(realCheckpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
        )
        writer.add(
            table = resultTable,
            brawlStarsPatchId = stagingPatchId,
            checkpoint = update(stagingCheckpoint, 90L),
            counts = sequenceOf(count(keyB, 0, 2, 0, 2, 0), count(keyC, 1, 0, 0, 1, 0)),
        )
        insertResultRow(brawlStarsPatchId = stagingPatchId, tierRange = "UNKNOWN_RANGE", brawlerBrawlStarsId = 16000009L)
        assertThat(resultStats(stagingPatchId)).hasSize(3)
        val realStatsBefore = resultStats()
        val realCheckpointBefore = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)!!.snapshot()

        // when
        writer.deleteStaging(
            table = resultTable,
            stagingPatchId = stagingPatchId,
            checkpoint = update(checkpoint = stagingCheckpoint, lastReadBattleId = 0L, version = 1L),
        )

        // then
        assertThat(resultStats(stagingPatchId)).isEmpty()
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)!!.version).isEqualTo(2L)
        assertThat(resultStats()).isEqualTo(realStatsBefore)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)!!.snapshot()).isEqualTo(realCheckpointBefore)
    }

    @Test
    fun `deleteStaging 은 임시 체크포인트의 수정 번호가 다르면 실패하고 임시 줄을 지우지 않는다`() {
        // given
        val stagingCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = stagingPatchId,
            checkpoint = update(stagingCheckpoint, 90L),
            counts = sequenceOf(count(keyB, 0, 2, 0, 2, 0)),
        )
        val stagingStatsBefore = resultStats(stagingPatchId)
        val stagingCheckpointBefore = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)!!.snapshot()

        // when & then
        assertThatThrownBy {
            writer.deleteStaging(
                table = resultTable,
                stagingPatchId = stagingPatchId,
                checkpoint = update(checkpoint = stagingCheckpoint, lastReadBattleId = 0L, version = 0L),
            )
        }.isInstanceOf(IllegalStateException::class.java)
        assertThat(resultStats(stagingPatchId)).isEqualTo(stagingStatsBefore)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)!!.snapshot()).isEqualTo(stagingCheckpointBefore)
    }

    @Test
    fun `deleteStaging 은 임시 체크포인트 줄이 없으면 실패하고 임시 줄을 지우지 않는다`() {
        // given
        val stagingCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = stagingPatchId,
            checkpoint = update(stagingCheckpoint, 90L),
            counts = sequenceOf(count(keyB, 0, 2, 0, 2, 0)),
        )
        writer.deleteStagingCheckpoint(stagingCheckpoint.id!!)
        val stagingStatsBefore = resultStats(stagingPatchId)

        // when & then
        assertThatThrownBy {
            writer.deleteStaging(
                table = resultTable,
                stagingPatchId = stagingPatchId,
                checkpoint = update(checkpoint = stagingCheckpoint, lastReadBattleId = 0L, version = 1L),
            )
        }.isInstanceOf(IllegalStateException::class.java)
        assertThat(resultStats(stagingPatchId)).isEqualTo(stagingStatsBefore).isNotEmpty()
    }

    @Test
    fun `deleteStaging 은 임시 번호가 아닌 패치 번호를 받지 않는다`() {
        // given
        val realCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(realCheckpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
        )
        val realStatsBefore = resultStats()
        val realCheckpointBefore = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)!!.snapshot()

        // when & then
        assertThatThrownBy {
            writer.deleteStaging(
                table = resultTable,
                stagingPatchId = patchId,
                checkpoint = update(checkpoint = realCheckpoint, lastReadBattleId = 100L, version = 1L),
            )
        }.isInstanceOf(IllegalArgumentException::class.java)
        assertThat(resultStats()).isEqualTo(realStatsBefore)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)!!.snapshot()).isEqualTo(realCheckpointBefore)
    }

    @Test
    fun `swapStaging 은 진짜 줄을 임시 줄로 바꾸고 체크포인트를 되돌린다`() {
        // given
        val realCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        val stagingCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(realCheckpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1), count(keyB, 0, 2, 0, 2, 0)),
        )
        writer.add(
            table = resultTable,
            brawlStarsPatchId = stagingPatchId,
            checkpoint = update(stagingCheckpoint, 90L),
            counts = sequenceOf(count(keyB, 5, 0, 1, 6, 2), count(keyC, 1, 0, 0, 1, 0)),
        )
        val lastBattleAt = Instant.parse("2026-11-07T01:02:03Z")

        // when
        val swapped =
            writer.swapStaging(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint = realCheckpoint, lastReadBattleId = 90L, version = 1L, lastBattleAt = lastBattleAt),
                stagingCheckpointId = stagingCheckpoint.id!!,
                stagingVersion = 1L,
            )

        // then
        assertThat(swapped).isTrue()
        assertThat(resultStats()).isEqualTo(
            mapOf(
                keyB.asStrings() to listOf(5L, 0L, 1L, 6L, 2L),
                keyC.asStrings() to listOf(1L, 0L, 0L, 1L, 0L),
            ),
        )
        assertThat(resultStats(stagingPatchId)).isEmpty()
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)).isNull()
        val saved = findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)!!
        assertThat(saved.lastReadBattleId).isEqualTo(90L)
        assertThat(saved.lastBattleAt).isEqualTo(lastBattleAt)
        assertThat(saved.version).isEqualTo(2L)
    }

    @Test
    fun `swapStaging 은 구간 목록에 없는 구간의 줄도 옮기고, 옮긴 줄을 지우지 않는다`() {
        // given: 진짜에는 목록의 구간 줄과 목록에 없는 'OLD_RANGE' 줄, 임시에는 목록의 구간 줄과 'UNKNOWN_RANGE' 줄
        val realCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        val stagingCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(realCheckpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
        )
        insertResultRow(brawlStarsPatchId = patchId, tierRange = "OLD_RANGE", brawlerBrawlStarsId = 16000008L)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = stagingPatchId,
            checkpoint = update(stagingCheckpoint, 90L),
            counts = sequenceOf(count(keyB, 0, 2, 0, 2, 0)),
        )
        insertResultRow(brawlStarsPatchId = stagingPatchId, tierRange = "UNKNOWN_RANGE", brawlerBrawlStarsId = 16000009L)

        // when
        val swapped =
            writer.swapStaging(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint = realCheckpoint, lastReadBattleId = 90L, version = 1L),
                stagingCheckpointId = stagingCheckpoint.id!!,
                stagingVersion = 1L,
            )

        // then
        assertThat(swapped).isTrue()
        assertThat(resultStats()).isEqualTo(
            mapOf(
                keyB.asStrings() to listOf(0L, 2L, 0L, 2L, 0L),
                listOf("UNKNOWN_RANGE", "15000001", "16000009") to listOf(1L, 0L, 0L, 1L, 0L),
            ),
        )
        assertThat(resultStats(stagingPatchId)).isEmpty()
    }

    @Test
    fun `swapStaging 은 진짜 체크포인트의 수정 번호가 다르면 아무것도 바꾸지 않고 false 를 준다`() {
        // given
        val realCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        val stagingCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(realCheckpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
        )
        writer.add(
            table = resultTable,
            brawlStarsPatchId = stagingPatchId,
            checkpoint = update(stagingCheckpoint, 90L),
            counts = sequenceOf(count(keyB, 0, 2, 0, 2, 0)),
        )
        val before = swapSnapshot()

        // when
        val swapped =
            writer.swapStaging(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint = realCheckpoint, lastReadBattleId = 90L, version = 0L),
                stagingCheckpointId = stagingCheckpoint.id!!,
                stagingVersion = 1L,
            )

        // then
        assertThat(swapped).isFalse()
        assertThat(swapSnapshot()).isEqualTo(before)
    }

    @Test
    fun `swapStaging 은 임시 체크포인트의 수정 번호가 다르면 실패하고 아무것도 바꾸지 않는다`() {
        // given
        val realCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)
        val stagingCheckpoint = createCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)
        writer.add(
            table = resultTable,
            brawlStarsPatchId = patchId,
            checkpoint = update(realCheckpoint, 100L),
            counts = sequenceOf(count(keyA, 3, 1, 0, 4, 1)),
        )
        writer.add(
            table = resultTable,
            brawlStarsPatchId = stagingPatchId,
            checkpoint = update(stagingCheckpoint, 90L),
            counts = sequenceOf(count(keyB, 0, 2, 0, 2, 0)),
        )
        val before = swapSnapshot()

        // when & then: 진짜 체크포인트는 고쳐진 뒤 임시 체크포인트 삭제에서 실패한다
        assertThatThrownBy {
            writer.swapStaging(
                table = resultTable,
                brawlStarsPatchId = patchId,
                checkpoint = update(checkpoint = realCheckpoint, lastReadBattleId = 90L, version = 1L),
                stagingCheckpointId = stagingCheckpoint.id!!,
                stagingVersion = 0L,
            )
        }.isInstanceOf(IllegalStateException::class.java)
        assertThat(swapSnapshot()).isEqualTo(before)
        assertThat(findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)!!.version).isEqualTo(1L)
    }

    private fun createCheckpoint(
        statsType: StatsType,
        brawlStarsPatchId: Long,
    ): StatsCheckpointEntity {
        writer.createCheckpoint(statsType = statsType, brawlStarsPatchId = brawlStarsPatchId, dateRange = range)
        return findCheckpoint(statsType, brawlStarsPatchId)!!
    }

    private fun findCheckpoint(
        statsType: StatsType,
        brawlStarsPatchId: Long,
    ): StatsCheckpointEntity? =
        checkpointJpaRepository
            .findAllByStatsType(statsType)
            .singleOrNull { it.brawlStarsPatchId == brawlStarsPatchId }

    /** 진짜·임시의 통계 줄과 두 체크포인트. 바꾸기가 아무것도 바꾸지 않았는지 비교한다. */
    private fun swapSnapshot() =
        listOf(
            resultStats(),
            resultStats(stagingPatchId),
            findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId)?.snapshot(),
            findCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, stagingPatchId)?.snapshot(),
        )

    private fun insertResultRow(
        brawlStarsPatchId: Long,
        tierRange: String,
        brawlerBrawlStarsId: Long,
    ) {
        jdbcTemplate.update(
            "insert into brawler_battle_result_stats (brawlstars_patch_id, tier_range, event_brawlstars_id, brawler_brawlstars_id," +
                " victory_count, defeat_count, draw_count, total_count, star_player_count, created_at, updated_at)" +
                " values (?, ?, 15000001, ?, 1, 0, 0, 1, 0, current_timestamp, current_timestamp)",
            brawlStarsPatchId,
            tierRange,
            brawlerBrawlStarsId,
        )
    }

    private fun createCheckpoint(statsType: StatsType): StatsCheckpointEntity {
        writer.createCheckpoint(statsType = statsType, brawlStarsPatchId = patchId, dateRange = range)
        return findCheckpoint(statsType)
    }

    private fun findCheckpoint(statsType: StatsType): StatsCheckpointEntity = checkpointJpaRepository.findAllByStatsType(statsType).single()

    private fun update(
        checkpoint: StatsCheckpointEntity,
        lastReadBattleId: Long,
        version: Long = 0L,
        lastBattleAt: Instant = Instant.parse("2026-11-08T00:00:00Z"),
    ) = StatsCheckpointUpdate(
        checkpointId = checkpoint.id!!,
        version = version,
        lastReadBattleId = lastReadBattleId,
        appliedStartDate = range.startDate,
        appliedEndDate = range.endDate,
        lastBattleAt = lastBattleAt,
    )

    private fun count(
        keys: List<Any>,
        vararg counts: Long,
    ) = PatchStatsCount(keys, counts.toList())

    private fun keysOf(brawlerBrawlStarsIds: LongRange): List<List<Any>> =
        brawlerBrawlStarsIds.map { listOf<Any>(StatsTierRange.TROPHY_1000_PLUS.name, 15000001L, it) }

    /** 결과 테이블에서 이 테스트의 패치 줄 중 condition 에 맞는 줄 수. 쓰기의 트랜잭션 안에서 부르면 그 트랜잭션이 쓴 줄이 보인다. */
    private fun resultRowCount(condition: String = "1 = 1"): Int =
        jdbcTemplate.queryForObject(
            "select count(*) from ${resultTable.name} where brawlstars_patch_id = ? and $condition",
            Int::class.java,
            patchId,
        )!!

    private fun List<Any>.asStrings(): List<String> = map { it.toString() }

    private fun resultStats(brawlStarsPatchId: Long = patchId) =
        support.statsOf(
            tableName = resultTable.name,
            keyColumns = resultTable.keyColumns,
            countColumns = resultTable.countColumns,
            brawlStarsPatchId = brawlStarsPatchId,
        )

    private fun rankStats() =
        support.statsOf(
            tableName = rankTable.name,
            keyColumns = rankTable.keyColumns,
            countColumns = rankTable.countColumns,
            brawlStarsPatchId = patchId,
        )

    private fun StatsCheckpointEntity.snapshot() = listOf(id, lastReadBattleId, appliedStartDate, appliedEndDate, lastBattleAt, version)
}
