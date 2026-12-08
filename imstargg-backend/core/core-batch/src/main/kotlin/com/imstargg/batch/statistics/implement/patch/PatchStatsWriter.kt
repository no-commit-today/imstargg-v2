package com.imstargg.batch.statistics.implement.patch

import com.imstargg.batch.statistics.domain.BattleStatsConstants
import com.imstargg.batch.statistics.domain.patch.BatchUpdateCounts
import com.imstargg.batch.statistics.domain.patch.PatchDateRange
import com.imstargg.batch.statistics.domain.patch.PatchStatsCount
import com.imstargg.batch.statistics.domain.patch.PatchStatsTable
import com.imstargg.batch.statistics.domain.patch.StagingPatchId
import com.imstargg.batch.statistics.domain.patch.StatsCheckpointUpdate
import com.imstargg.core.enums.StatsTierRange
import com.imstargg.core.enums.StatsType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.SqlParameterValue
import org.springframework.stereotype.Component
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.TransactionDefinition
import org.springframework.transaction.support.TransactionTemplate
import java.sql.Types
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/**
 * 패치 통계 줄과 체크포인트 줄을 한 트랜잭션으로 쓴다.
 *
 * ## 지키는 규칙
 * 한 패치의 통계는 "전투 날짜가 적용한 범위 안이고 id 가 체크포인트 이하"인 원본 전투를 집계한 값과 같다.
 * 그래서 통계 줄을 바꾸는 트랜잭션은 모두 체크포인트 줄을 함께 바꾼다.
 *
 * ## 쓰기 순서
 * 1. 첫 문장은 체크포인트 줄의 조건부 갱신(또는 삭제)이다. 수정 번호가 읽었을 때와 같을 때만 고치고,
 *    고쳐진 줄이 하나가 아니면 다른 실행이 먼저 쓴 것이므로 통계 줄을 건드리기 전에 실패한다.
 *    JPA 의 `@Version` 이나 더티 체킹을 쓰지 않는 것은 갱신이 커밋 때로 밀려 통계 줄보다 늦어지기 때문이다.
 * 2. 더하기는 묶음(1,000개)마다 키로 갱신하고, 그 묶음에서 갱신된 줄이 없는 키를 바로 넣는다.
 *    `on conflict`·`merge` 는 H2 와 PostgreSQL 에서 같은 문장으로 돌지 않아 쓰지 않는다.
 * 3. 빼기는 뺄 수 있을 때만 갱신되게 조건을 건다. 갱신되지 않은 키가 있으면 통계와 원본이 어긋난 것이므로 실패한다.
 *    합이 0 이 된 줄은 지운다.
 * 4. 교체([swapStaging])는 진짜 체크포인트 갱신 → 임시 체크포인트 삭제 → 진짜 통계 줄 삭제 → 임시 통계 줄의 패치 번호 고치기
 *    순이고 한 트랜잭션이다. 지우기를 모두 마친 뒤에 고친다. 구간마다 지우기와 고치기를 번갈아 하면 끝의 조건 없는 지우기가
 *    방금 옮긴 줄을 지운다.
 *
 * [add]·[subtract]·[subtractLast] 가 한 번에 받는 값(`counts`)에 같은 키는 하나다(집계기가 키마다 한 줄을 준다).
 * 이를 어긴 더하기는 같은 묶음 안의 없던 키만 유니크 위반으로 실패한다. 묶음이 다르면 앞 묶음이 넣은 줄에 뒤 묶음이 더한다.
 * 받은 값을 한 번만 훑으며 묶음마다 보내고, 목록으로 모으지 않는다. 범위 맞추기가 넘기는 3인 조합 하루치가 100만 줄을 넘는다
 * (`docs/superpowers/specs/2026-11-29-patch-stats-range-align-memory-design.md`). 셋 다 받은 줄 수를 돌려준다.
 *
 * 예외는 잡지 않는다. 트랜잭션이 되돌려지고 다음 실행이 체크포인트에서 잇는다.
 */
@Component
class PatchStatsWriter(
    private val jdbcTemplate: JdbcTemplate,
    txManager: PlatformTransactionManager,
) {
    private val transactionTemplate =
        TransactionTemplate(txManager).apply {
            propagationBehavior = TransactionDefinition.PROPAGATION_REQUIRES_NEW
        }

    fun createCheckpoint(
        statsType: StatsType,
        brawlStarsPatchId: Long,
        dateRange: PatchDateRange,
    ) {
        transactionTemplate.executeWithoutResult {
            jdbcTemplate.update(
                INSERT_CHECKPOINT_SQL,
                statsType.name,
                brawlStarsPatchId,
                dateValue(dateRange.startDate),
                dateValue(dateRange.endDate),
            )
        }
    }

    fun add(
        table: PatchStatsTable,
        brawlStarsPatchId: Long,
        checkpoint: StatsCheckpointUpdate,
        counts: Sequence<PatchStatsCount>,
    ): Int =
        transactionTemplate.execute {
            updateCheckpoint(checkpoint)
            addToRows(table = table, brawlStarsPatchId = brawlStarsPatchId, counts = counts)
        }

    fun subtract(
        table: PatchStatsTable,
        brawlStarsPatchId: Long,
        checkpoint: StatsCheckpointUpdate,
        counts: Sequence<PatchStatsCount>,
    ): Int =
        transactionTemplate.execute {
            updateCheckpoint(checkpoint)
            val rowCount = subtractFromRows(table = table, brawlStarsPatchId = brawlStarsPatchId, counts = counts)
            deleteZeroRows(table, brawlStarsPatchId)
            rowCount
        }

    /**
     * 범위의 마지막 날을 뺀다. 체크포인트 줄을 지운다.
     *
     * 빼고 나서 그 패치의 통계 줄이 남아 있으면 실패한다(통계와 원본이 어긋난 것이다).
     * 같은 트랜잭션이라 체크포인트 줄도 되돌아간다.
     */
    fun subtractLast(
        table: PatchStatsTable,
        brawlStarsPatchId: Long,
        checkpointId: Long,
        version: Long,
        counts: Sequence<PatchStatsCount>,
    ): Int =
        transactionTemplate.execute {
            val deleted = jdbcTemplate.update(DELETE_CHECKPOINT_WITH_VERSION_SQL, checkpointId, version)
            check(deleted == 1) {
                "체크포인트 줄의 수정 번호가 다르다. checkpointId=$checkpointId, version=$version, deleted=$deleted"
            }
            val rowCount = subtractFromRows(table = table, brawlStarsPatchId = brawlStarsPatchId, counts = counts)
            deleteZeroRows(table, brawlStarsPatchId)
            val remaining =
                jdbcTemplate.queryForObject(
                    "select count(*) from ${table.name} where brawlstars_patch_id = ?",
                    Long::class.java,
                    brawlStarsPatchId,
                )
            check(remaining == 0L) {
                "마지막 날을 뺀 뒤에도 통계 줄이 남았다. brawlStarsPatchId=$brawlStarsPatchId, remaining=$remaining"
            }
            rowCount
        }

    /**
     * 지워진 패치의 통계 줄과 체크포인트 줄을 지운다.
     *
     * 한 트랜잭션이 너무 커지지 않게 티어 구간마다 나눠 지운다. 중간에 죽어도 체크포인트 줄이 남아 있으므로
     * 다음 실행이 다시 지운다. 마지막 트랜잭션은 체크포인트 줄을 지운 뒤 그 패치의 통계 줄을 한 번 더 지워,
     * 티어 구간 목록에 없는 값의 줄이 있어도 남기지 않는다.
     *
     * 수정 번호를 확인하지 않는다. 같은 유형의 실행이 겹치지 않는다는 전제(CronJob 의 `concurrencyPolicy: Forbid`)에 기댄다.
     * 지워진 패치의 임시 줄(임시 통계 줄과 임시 체크포인트 줄)을 지울 때도 쓰며, 이 줄은 손으로 돌린 재집계가 아직 쓰고 있을 수 있다.
     * 그래도 괜찮다. 진짜 패치가 이미 지워져, 그 재집계의 다음 더하기와 교체는 없어졌거나 바뀐 제 임시 체크포인트에 걸려 실패하고,
     * 어느 쪽이든 끝 상태는 그 패치의 줄이 모두 지워진 것이다.
     */
    fun deletePatch(
        table: PatchStatsTable,
        brawlStarsPatchId: Long,
        checkpointId: Long,
    ) {
        val sql = deleteByTierRangeSql(table)
        StatsTierRange.entries.forEach { tierRange ->
            transactionTemplate.executeWithoutResult {
                jdbcTemplate.update(sql, brawlStarsPatchId, tierRange.name)
            }
        }
        transactionTemplate.executeWithoutResult {
            jdbcTemplate.update(DELETE_CHECKPOINT_SQL, checkpointId)
            jdbcTemplate.update(deleteByPatchSql(table), brawlStarsPatchId)
        }
    }

    /**
     * 임시 체크포인트 줄을 id 로 지운다. 임시 패치 번호(음수)의 줄만 지운다. 수정 번호를 보지 않는다.
     *
     * 지워진 줄 수를 확인하지 않는다. 이미 없으면 할 일이 없다. 겹쳐 돌던 앞선 재집계는 제 임시 체크포인트를 잃어
     * 다음 지우기·더하기·교체에서 실패한다. 진짜 체크포인트의 id 가 잘못 넘어와도 지우지 않게 패치 번호 조건을 건다.
     */
    fun deleteStagingCheckpoint(stagingCheckpointId: Long) {
        transactionTemplate.executeWithoutResult {
            jdbcTemplate.update(DELETE_STAGING_CHECKPOINT_SQL, stagingCheckpointId)
        }
    }

    /**
     * 임시 통계 줄을 모두 지운다. 한 트랜잭션이고 첫 문장은 임시 체크포인트의 조건부 갱신이다(수정 번호가 1 오른다).
     * 체크포인트가 고쳐지지 않으면(줄이 없거나 수정 번호가 다르면) 실패하고 통계 줄을 건드리지 않는다.
     *
     * 체크포인트 문장이 먼저인 것은 제 임시 체크포인트가 다른 재집계에게 지워지고 새로 만들어진 실행이, 그 재집계의
     * 임시 통계 줄을 지우기 전에 실패하게 하려는 것이다. 체크포인트 없이 줄부터 지우면 남의 줄을 지우고도 그 실행을
     * 실패시키지 못해, 그 실행이 모자란 줄을 진짜 줄과 바꾼다. 그래서 체크포인트 없이 통계 줄만 지우는 길을 두지 않는다.
     *
     * 통계 줄은 티어 구간마다 나눠 지우고, 끝에 구간 조건 없이 한 번 더 지워 구간 목록에 없는 값의 줄도 남기지 않는다.
     * 진짜 통계 줄을 지우지 않게 임시 패치 번호만 받는다.
     */
    fun deleteStaging(
        table: PatchStatsTable,
        stagingPatchId: Long,
        checkpoint: StatsCheckpointUpdate,
    ) {
        require(StagingPatchId.isStaging(stagingPatchId)) { "임시 패치 번호가 아니다. stagingPatchId=$stagingPatchId" }
        transactionTemplate.executeWithoutResult {
            updateCheckpoint(checkpoint)
            val sql = deleteByTierRangeSql(table)
            StatsTierRange.entries.forEach { tierRange ->
                jdbcTemplate.update(sql, stagingPatchId, tierRange.name)
            }
            jdbcTemplate.update(deleteByPatchSql(table), stagingPatchId)
        }
    }

    /**
     * 임시 줄을 진짜 줄과 바꾼다. 한 트랜잭션이다.
     * 진짜 체크포인트의 수정 번호가 checkpoint.version 과 다르면 아무것도 바꾸지 않고 false 를 준다.
     * 임시 체크포인트가 (id, 수정 번호)로 지워지지 않으면 실패한다.
     *
     * 진짜 쪽의 불일치는 그 사이 평소 잡이 쓴 것이라 흔히 일어나고, 호출한 쪽이 진짜 체크포인트를 다시 읽어 다시 시도하면
     * 풀린다. 그래서 트랜잭션을 되돌림으로 표시하고 false 를 준다. 임시 쪽의 불일치는 같은 대상의 재집계가 겹쳐 돈 것이라
     * 다시 시도해도 풀리지 않으므로 실패한다.
     *
     * 문장 순서와 이유는 클래스 KDoc 의 "쓰기 순서" 4 를 따른다. 지우기와 고치기는 각각 티어 구간마다 나눠 문장 하나가
     * 너무 커지지 않게 하고, 끝에 구간 조건 없이 한 번 더 보내 구간 목록에 없는 값의 줄도 지우고 옮긴다.
     */
    fun swapStaging(
        table: PatchStatsTable,
        brawlStarsPatchId: Long,
        checkpoint: StatsCheckpointUpdate,
        stagingCheckpointId: Long,
        stagingVersion: Long,
    ): Boolean {
        val stagingPatchId = StagingPatchId.of(brawlStarsPatchId)
        return transactionTemplate.execute { status ->
            if (updateCheckpointRows(checkpoint) != 1) {
                status.setRollbackOnly()
                return@execute false
            }
            val deleted = jdbcTemplate.update(DELETE_CHECKPOINT_WITH_VERSION_SQL, stagingCheckpointId, stagingVersion)
            check(deleted == 1) {
                "임시 체크포인트 줄의 수정 번호가 다르다. " +
                    "stagingCheckpointId=$stagingCheckpointId, stagingVersion=$stagingVersion, deleted=$deleted"
            }
            val deleteSql = deleteByTierRangeSql(table)
            StatsTierRange.entries.forEach { tierRange ->
                jdbcTemplate.update(deleteSql, brawlStarsPatchId, tierRange.name)
            }
            jdbcTemplate.update(deleteByPatchSql(table), brawlStarsPatchId)
            val updateSql = "update ${table.name} set brawlstars_patch_id = ? where brawlstars_patch_id = ? and tier_range = ?"
            StatsTierRange.entries.forEach { tierRange ->
                jdbcTemplate.update(updateSql, brawlStarsPatchId, stagingPatchId, tierRange.name)
            }
            jdbcTemplate.update(
                "update ${table.name} set brawlstars_patch_id = ? where brawlstars_patch_id = ?",
                brawlStarsPatchId,
                stagingPatchId,
            )
            true
        }
    }

    private fun updateCheckpoint(checkpoint: StatsCheckpointUpdate) {
        val updated = updateCheckpointRows(checkpoint)
        check(updated == 1) {
            "체크포인트 줄의 수정 번호가 다르다. " +
                "checkpointId=${checkpoint.checkpointId}, version=${checkpoint.version}, updated=$updated"
        }
    }

    /** 체크포인트 줄을 수정 번호가 같을 때만 고치고, 고쳐진 줄 수를 돌려준다. */
    private fun updateCheckpointRows(checkpoint: StatsCheckpointUpdate): Int =
        jdbcTemplate.update(
            UPDATE_CHECKPOINT_SQL,
            checkpoint.lastReadBattleId,
            dateValue(checkpoint.appliedStartDate),
            dateValue(checkpoint.appliedEndDate),
            timestampValue(checkpoint.lastBattleAt),
            checkpoint.checkpointId,
            checkpoint.version,
        )

    /** 묶음마다 키로 더하고, 그 묶음에서 갱신된 줄이 없는 키를 바로 넣는다. 받은 줄 수를 돌려준다. */
    private fun addToRows(
        table: PatchStatsTable,
        brawlStarsPatchId: Long,
        counts: Sequence<PatchStatsCount>,
    ): Int {
        val updateSql =
            "update ${table.name} set " +
                table.countColumns.joinToString { "$it = $it + ?" } +
                ", updated_at = current_timestamp" +
                " where brawlstars_patch_id = ?" +
                table.keyColumns.joinToString("") { " and $it = ?" }
        val columns = listOf("brawlstars_patch_id") + table.keyColumns + table.countColumns
        val insertSql =
            "insert into ${table.name} (${columns.joinToString()}, created_at, updated_at)" +
                " values (${columns.joinToString { "?" }}, current_timestamp, current_timestamp)"
        var rowCount = 0
        counts.chunked(BattleStatsConstants.BATCH_SIZE).forEach { chunk ->
            val updateArgs = chunk.map { (it.counts + brawlStarsPatchId + it.keys).toTypedArray<Any>() }
            val missing = batchUpdateCounts(updateSql, updateArgs).zeroIndexes().map { chunk[it] }
            if (missing.isNotEmpty()) {
                // insert 묶음의 줄별 결과는 reWriteBatchedInserts 에서 SUCCESS_NO_INFO 일 수 있어 보지 않는다.
                // 실패는 예외로 올라온다(유니크 위반 포함).
                jdbcTemplate.batchUpdate(insertSql, missing.map { (listOf<Any>(brawlStarsPatchId) + it.keys + it.counts).toTypedArray() })
            }
            rowCount += chunk.size
        }
        return rowCount
    }

    /** 묶음마다 키로 뺀다. 갱신되지 않은 키가 있으면 그 묶음에서 실패한다. 받은 줄 수를 돌려준다. */
    private fun subtractFromRows(
        table: PatchStatsTable,
        brawlStarsPatchId: Long,
        counts: Sequence<PatchStatsCount>,
    ): Int {
        val sql =
            "update ${table.name} set " +
                table.countColumns.joinToString { "$it = $it - ?" } +
                ", updated_at = current_timestamp" +
                " where brawlstars_patch_id = ?" +
                table.keyColumns.joinToString("") { " and $it = ?" } +
                table.countColumns.joinToString("") { " and $it >= ?" }
        var rowCount = 0
        counts.chunked(BattleStatsConstants.BATCH_SIZE).forEach { chunk ->
            val args = chunk.map { (it.counts + brawlStarsPatchId + it.keys + it.counts).toTypedArray<Any>() }
            batchUpdateCounts(sql, args).requireAllOne()
            rowCount += chunk.size
        }
        return rowCount
    }

    private fun deleteByTierRangeSql(table: PatchStatsTable): String =
        "delete from ${table.name} where brawlstars_patch_id = ? and tier_range = ?"

    private fun deleteByPatchSql(table: PatchStatsTable): String = "delete from ${table.name} where brawlstars_patch_id = ?"

    private fun deleteZeroRows(
        table: PatchStatsTable,
        brawlStarsPatchId: Long,
    ) {
        jdbcTemplate.update("delete from ${table.name} where brawlstars_patch_id = ? and total_count = 0", brawlStarsPatchId)
    }

    private fun batchUpdateCounts(
        sql: String,
        args: List<Array<Any>>,
    ): BatchUpdateCounts {
        val result = jdbcTemplate.batchUpdate(sql, args)
        check(result.size == args.size) { "줄별 결과의 수가 보낸 줄 수와 다르다. sent=${args.size}, result=${result.size}" }
        return BatchUpdateCounts(result)
    }

    // PostgreSQL 드라이버는 타입 없는 null 과 Instant 를 받지 않으므로 SQL 타입을 밝혀 넘긴다.
    private fun dateValue(date: LocalDate?) = SqlParameterValue(Types.DATE, date)

    private fun timestampValue(instant: Instant?) = SqlParameterValue(Types.TIMESTAMP_WITH_TIMEZONE, instant?.atOffset(ZoneOffset.UTC))

    companion object {
        private const val INSERT_CHECKPOINT_SQL =
            "insert into stats_checkpoint (stats_type, brawlstars_patch_id, last_read_battle_id, applied_start_date," +
                " applied_end_date, last_battle_at, version, created_at, updated_at)" +
                " values (?, ?, 0, ?, ?, null, 0, current_timestamp, current_timestamp)"
        private const val UPDATE_CHECKPOINT_SQL =
            "update stats_checkpoint set last_read_battle_id = ?, applied_start_date = ?, applied_end_date = ?," +
                " last_battle_at = ?, version = version + 1, updated_at = current_timestamp" +
                " where stats_checkpoint_id = ? and version = ?"
        private const val DELETE_CHECKPOINT_WITH_VERSION_SQL =
            "delete from stats_checkpoint where stats_checkpoint_id = ? and version = ?"
        private const val DELETE_CHECKPOINT_SQL = "delete from stats_checkpoint where stats_checkpoint_id = ?"
        private const val DELETE_STAGING_CHECKPOINT_SQL =
            "delete from stats_checkpoint where stats_checkpoint_id = ? and brawlstars_patch_id < 0"
    }
}
