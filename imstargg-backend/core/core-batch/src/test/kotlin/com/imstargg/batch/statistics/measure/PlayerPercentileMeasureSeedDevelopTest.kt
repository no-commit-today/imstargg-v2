package com.imstargg.batch.statistics.measure

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.CHURN_BASE_AT
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.LATEST_HOUR_FROM
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.SEED_RECEIVED_AT
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.SNAPSHOT_HOUR_ROWS
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.SNAPSHOT_INTERVAL
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.poolRows
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.timestamptz
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerSnapshotJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileValueJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.JdbcTemplate
import java.sql.PreparedStatement
import java.sql.Types
import java.util.SplittableRandom
import javax.sql.DataSource

private val log = KotlinLogging.logger {}

/**
 * 측정용 PostgreSQL 에 풀 크기의 백분위 값 테이블, 스냅샷 두 시간치, 분포 대역 테이블의 앞 세대를 넣는다.
 *
 * 값 줄은 테스트 안의 JDBC 묶음 넣기로 넣는다(엔티티로 넣으면 1,190만 줄에 너무 오래 걸린다). 트로피 묶음이 엔티티가 쓰는 것과 같은지
 * 처음에 엔티티로 넣은 줄과 견줘 본다. 이미 넣은 줄 다음 ID 부터 이어 넣는다. 스냅샷은 엔티티로 넣는다.
 */
@Tag("develop")
@SpringBootTest(
    properties = [
        PlayerPercentileMeasureDatabase.DRIVER,
        PlayerPercentileMeasureDatabase.JDBC_URL,
        PlayerPercentileMeasureDatabase.USERNAME,
        PlayerPercentileMeasureDatabase.PASSWORD,
        PlayerPercentileMeasureDatabase.SOCKET_TIMEOUT,
        PlayerPercentileMeasureDatabase.REWRITE_BATCHED_INSERTS,
        PlayerPercentileMeasureDatabase.DDL_AUTO,
        PlayerPercentileMeasureDatabase.HBM2DDL_AUTO,
    ],
)
class PlayerPercentileMeasureSeedDevelopTest(
    private val dataSource: DataSource,
    private val jdbcTemplate: JdbcTemplate,
    private val valueRepository: PlayerPercentileValueJpaRepository,
    private val snapshotRepository: CollectionPlayerSnapshotJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
) : CoreBatchContextTest() {
    @Test
    fun `측정 DB 에 풀 크기의 값 줄과 두 시간치 스냅샷과 분포의 앞 세대를 넣는다`() {
        // given
        PlayerPercentileMeasureDatabase.assertMeasureDatabase(jdbcTemplate)
        assertBrawlerTrophiesSameAsEntity()

        // when
        seedValues()
        seedSnapshots()
        val previousGenerationRows = PlayerPercentileMeasureDistributionWriter(dataSource).ensurePreviousGeneration()

        // then
        assertThat(count("select count(*) from player_percentile_value")).isEqualTo(poolRows)
        assertThat(count("select count(*) from collection_player_snapshot")).isEqualTo(2L * SNAPSHOT_HOUR_ROWS)
        assertThat(previousGenerationRows).isGreaterThan(0)
        log.info { "[측정 시드] 끝 values=$poolRows snapshots=${2 * SNAPSHOT_HOUR_ROWS} previousGenerationRows=$previousGenerationRows" }
    }

    /** 같은 계정을 엔티티와 JDBC 로 하나씩 넣어 트로피 묶음과 값 열이 같은지 본다. 두 줄은 풀 밖의 ID 라 끝나면 지운다. */
    private fun assertBrawlerTrophiesSameAsEntity() {
        val account =
            generateSequence(1L) { it + 1 }
                .map { PlayerPercentileMeasureValueGenerator.account(it) }
                .first { it.result == CollectionPlayerSnapshotResult.FOUND && (it.brawlerCount ?: 0) > 1 }
        val entityId = CHECK_ID
        val jdbcId = CHECK_ID + 1
        jdbcTemplate.update("delete from player_percentile_value where collection_player_id in (?, ?)", entityId, jdbcId)
        transactionRunner.run { _, _ ->
            valueRepository.saveAndFlush(PlayerPercentileValueEntity.from(account.toRow(entityId, SEED_RECEIVED_AT)))
        }
        dataSource.connection.use { connection ->
            connection.prepareStatement(INSERT_VALUE_SQL).use { statement ->
                bindValue(statement = statement, collectionPlayerId = jdbcId, account = account)
                statement.executeUpdate()
            }
        }
        val compared =
            jdbcTemplate.queryForMap(
                """
                select a.brawler_trophies = b.brawler_trophies             as same_trophies,
                       a.brawler_trophies::text = b.brawler_trophies::text as same_text,
                       pg_column_size(a.brawler_trophies)                  as entity_size,
                       pg_column_size(b.brawler_trophies)                  as jdbc_size,
                       (a.received_at, a.result, a.trophies, a.highest_trophies, a.exp_level, a.brawler_count, a.victories_3vs3,
                        a.victories_solo, a.victories_duo, a.ranked_season_id, a.ranked_rank, a.ranked_elo, a.highest_season_ranked_elo)
                           = (b.received_at, b.result, b.trophies, b.highest_trophies, b.exp_level, b.brawler_count, b.victories_3vs3,
                              b.victories_solo, b.victories_duo, b.ranked_season_id, b.ranked_rank, b.ranked_elo,
                              b.highest_season_ranked_elo)                 as same_columns,
                       a.brawler_trophies::text                            as entity_text
                from player_percentile_value a, player_percentile_value b
                where a.collection_player_id = ? and b.collection_player_id = ?
                """.trimIndent(),
                entityId,
                jdbcId,
            )
        jdbcTemplate.update("delete from player_percentile_value where collection_player_id in (?, ?)", entityId, jdbcId)
        log.info { "[측정 시드] 엔티티와 JDBC 의 트로피 묶음 견줌 $compared" }
        assertThat(compared["same_trophies"]).isEqualTo(true)
        assertThat(compared["same_text"]).isEqualTo(true)
        assertThat(compared["entity_size"]).isEqualTo(compared["jdbc_size"])
        assertThat(compared["same_columns"]).isEqualTo(true)
    }

    private fun seedValues() {
        val start =
            count("select coalesce(max(collection_player_id), 0) from player_percentile_value where collection_player_id <= $poolRows") + 1
        log.info { "[측정 시드] 값 줄을 $start 부터 $poolRows 까지 넣는다" }
        val startedAt = System.nanoTime()
        dataSource.connection.use { connection ->
            connection.autoCommit = false
            connection.prepareStatement(INSERT_VALUE_SQL).use { statement ->
                var chunkStart = start
                while (chunkStart <= poolRows) {
                    val chunkEnd = minOf(chunkStart + COMMIT_ROWS - 1, poolRows)
                    for (id in chunkStart..chunkEnd) {
                        bindValue(
                            statement = statement,
                            collectionPlayerId = id,
                            account = PlayerPercentileMeasureValueGenerator.account(id),
                        )
                        statement.addBatch()
                        if ((id - chunkStart + 1) % BATCH_ROWS == 0L) statement.executeBatch()
                    }
                    statement.executeBatch()
                    connection.commit()
                    if (chunkEnd % PROGRESS_ROWS == 0L || chunkEnd == poolRows) {
                        val elapsedSeconds = (System.nanoTime() - startedAt) / 1_000_000_000
                        log.info { "[측정 시드] 값 줄 $chunkEnd / $poolRows, ${elapsedSeconds}초" }
                    }
                    chunkStart = chunkEnd + 1
                }
            }
        }
    }

    /** 스냅샷 두 시간치. ID 는 풀 전체에서 고르게 뽑는다(순회처럼). 앞 한 시간은 기준 시각부터, 뒤 한 시간은 그 한 시간 뒤부터다. */
    private fun seedSnapshots() {
        val existing = count("select count(*) from collection_player_snapshot")
        if (existing == 2L * SNAPSHOT_HOUR_ROWS) return
        check(existing == 0L) { "스냅샷 테이블이 반쯤 차 있다: $existing" }
        val random = SplittableRandom(SNAPSHOT_ID_SEED)
        val ids = LinkedHashSet<Long>()
        while (ids.size < 2 * SNAPSHOT_HOUR_ROWS) ids += random.nextLong(1, poolRows + 1)
        val snapshots =
            ids.mapIndexed { index, id ->
                val hourFrom = if (index < SNAPSHOT_HOUR_ROWS) CHURN_BASE_AT else LATEST_HOUR_FROM
                val receivedAt = hourFrom.plus(SNAPSHOT_INTERVAL.multipliedBy((index % SNAPSHOT_HOUR_ROWS).toLong()))
                id to receivedAt
            }
        snapshots.chunked(SNAPSHOT_SAVE_ROWS).forEach { chunk ->
            transactionRunner.run { entityManager, _ ->
                snapshotRepository.saveAll(
                    chunk.map { (id, receivedAt) ->
                        PlayerPercentileMeasureValueGenerator.snapshot(collectionPlayerId = id, receivedAt = receivedAt)
                    },
                )
                entityManager.flush()
                entityManager.clear()
            }
        }
        log.info { "[측정 시드] 스냅샷 ${snapshots.size}줄을 넣었다" }
    }

    private fun bindValue(
        statement: PreparedStatement,
        collectionPlayerId: Long,
        account: PlayerPercentileMeasureAccount,
    ) {
        statement.setLong(1, collectionPlayerId)
        statement.setObject(2, timestamptz(SEED_RECEIVED_AT))
        statement.setString(3, account.result.name)
        statement.setObject(4, account.trophies, Types.INTEGER)
        statement.setObject(5, account.highestTrophies, Types.INTEGER)
        statement.setObject(6, account.expLevel, Types.INTEGER)
        statement.setObject(7, account.brawlerCount, Types.INTEGER)
        statement.setObject(8, account.victories3vs3, Types.INTEGER)
        statement.setObject(9, account.victoriesSolo, Types.INTEGER)
        statement.setObject(10, account.victoriesDuo, Types.INTEGER)
        statement.setObject(11, account.rankedSeasonId, Types.INTEGER)
        statement.setObject(12, account.rankedRank, Types.INTEGER)
        statement.setObject(13, account.rankedElo, Types.INTEGER)
        statement.setObject(14, account.highestSeasonRankedElo, Types.INTEGER)
        statement.setString(15, account.brawlerTrophiesJson())
    }

    private fun count(sql: String): Long = jdbcTemplate.queryForObject(sql, Long::class.java)!!

    companion object {
        private const val COMMIT_ROWS = 10_000L
        private const val BATCH_ROWS = 1_000L
        private const val PROGRESS_ROWS = 500_000L
        private const val SNAPSHOT_SAVE_ROWS = 1_000
        private const val SNAPSHOT_ID_SEED = 20_261_210L

        /** 엔티티와 견줄 두 줄의 ID. 풀의 ID 보다 크다. */
        private const val CHECK_ID = 9_000_000_000L

        private const val INSERT_VALUE_SQL =
            "insert into player_percentile_value (collection_player_id, received_at, result, trophies, highest_trophies, exp_level, " +
                "brawler_count, victories_3vs3, victories_solo, victories_duo, ranked_season_id, ranked_rank, ranked_elo, " +
                "highest_season_ranked_elo, brawler_trophies) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb)"
    }
}
