package com.imstargg.batch.statistics.measure

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileAccount
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounter
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileGenerationPlanner
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileStratum
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileWeights
import com.imstargg.batch.statistics.implement.percentile.PlayerPercentileValueReader
import com.imstargg.batch.statistics.implement.percentile.PlayerPercentileValueSyncer
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.LATEST_HOUR_FROM
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.RECOUNT_PAGE_SIZE
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.REFERENCE_AT
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.SNAPSHOT_HOUR_ROWS
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.poolRows
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.timestamptz
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerSnapshotJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow
import com.imstargg.infrastructure.db.core.statistics.percentile.QPlayerPercentileValueEntity.Companion.playerPercentileValueEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileValueJpaRepository
import com.querydsl.core.types.Projections
import jakarta.persistence.EntityManagerFactory
import org.assertj.core.api.Assertions.assertThat
import org.hibernate.SessionFactory
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.MethodOrderer
import org.junit.jupiter.api.Order
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.TestMethodOrder
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.PreparedStatementSetter
import org.springframework.jdbc.core.RowMapper
import java.sql.Timestamp
import java.time.Duration
import java.time.Instant
import javax.sql.DataSource

/**
 * 시간마다 도는 백분위 잡의 한 실행(옮기기 → 읽기 → 세기 → 요약 → 세대 쓰기 · 앞 세대 정리)을 풀 크기로 잰다.
 * 시드(PlayerPercentileMeasureSeedDevelopTest)와 고쳐 쓰기(measure/player-percentile-churn.sql)가 끝난 측정 DB 에서 돈다.
 *
 * 테스트마다 준비(시간 밖)에서 자기 시작 상태를 만든다. 앞 테스트가 1.8만 줄을 이미 옮겼으면 받은 시각을 하루 앞으로 되돌린다.
 * 지점(체크포인트)이 있으면 앞 옮기기가 돈 것이다. 첫 테스트는 고쳐 쓰기 직후의 상태를 그대로 쓰도록 되돌리지 않는다(되돌리는 문장이 그 쪽을 캐시에 올린다).
 * 시드한 줄을 통째로 지우지 않는다. 지우는 것은 "모두 넣기"의 1.8만 줄뿐이고 그 테스트가 다시 넣는다.
 *
 * 한 흐름 테스트는 운영처럼 JVM 하나에 하나씩 돌린다(Gradle 의 --tests 로 하나만 고른다).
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
        PlayerPercentileMeasureDatabase.GENERATE_STATISTICS,
        PlayerPercentileMeasureDatabase.STATEMENT_INSPECTOR,
        PlayerPercentileMeasureDatabase.QUIET_SESSION_METRICS,
    ],
)
@TestMethodOrder(MethodOrderer.OrderAnnotation::class)
class PlayerPercentileMeasureDevelopTest(
    private val syncer: PlayerPercentileValueSyncer,
    private val reader: PlayerPercentileValueReader,
    private val valueRepository: PlayerPercentileValueJpaRepository,
    private val snapshotRepository: CollectionPlayerSnapshotJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
    private val dataSource: DataSource,
    private val jdbcTemplate: JdbcTemplate,
    entityManagerFactory: EntityManagerFactory,
) : CoreBatchContextTest() {
    private val statistics = entityManagerFactory.unwrap(SessionFactory::class.java).statistics
    private val distributionWriter = PlayerPercentileMeasureDistributionWriter(dataSource)

    @BeforeEach
    fun `측정 DB 인지 본다`() {
        PlayerPercentileMeasureDatabase.assertMeasureDatabase(jdbcTemplate)
    }

    @Test
    @Order(1)
    fun `한 흐름 - 7일 창 약 300만 줄`() {
        // given
        rewindLatestHourIfSynced()

        // when
        val flow = runOneFlow(testName = "한 흐름 - 7일 창", readFromWindow = true)

        // then
        assertThat(flow.sync.updatedCount).isEqualTo(SNAPSHOT_HOUR_ROWS.toLong())
        val expectedReadCount = count("select count(*) from player_percentile_value where received_at >= ?", flow.readFrom)
        assertThat(flow.readCount).isEqualTo(expectedReadCount)
        assertThat(flow.readCount).isBetween((poolRows * 0.26).toLong(), (poolRows * 0.28).toLong() + SNAPSHOT_HOUR_ROWS)
        assertGenerationWritten(flow)
    }

    @Test
    @Order(2)
    fun `옮기기 1만8천 줄 - 모두 고쳐 쓰기`() {
        // given
        rewindLatestHourIfSynced()

        // when
        val result =
            recorder("옮기기 - 모두 고쳐 쓰기").use { recorder ->
                recorder.stage("옮기기") { syncer.sync(syncFrom = LATEST_HOUR_FROM, overwrite = false) }
            }

        // then
        assertThat(result.readCount).isEqualTo(SNAPSHOT_HOUR_ROWS.toLong())
        assertThat(result.updatedCount).isEqualTo(SNAPSHOT_HOUR_ROWS.toLong())
        assertThat(result.syncedReceivedAt).isEqualTo(REFERENCE_AT)
    }

    @Test
    @Order(3)
    fun `옮기기 1만8천 줄 - 모두 넣기`() {
        // given
        jdbcTemplate.update(
            "delete from player_percentile_value v using collection_player_snapshot s " +
                "where s.collection_player_id = v.collection_player_id and s.received_at >= ?",
            timestamptz(LATEST_HOUR_FROM),
        )
        jdbcTemplate.update("delete from player_percentile_checkpoint")

        // when
        val result =
            recorder("옮기기 - 모두 넣기").use { recorder ->
                recorder.stage("옮기기") { syncer.sync(syncFrom = LATEST_HOUR_FROM, overwrite = false) }
            }

        // then
        assertThat(result.readCount).isEqualTo(SNAPSHOT_HOUR_ROWS.toLong())
        assertThat(result.insertedCount).isEqualTo(SNAPSHOT_HOUR_ROWS.toLong())
        assertThat(count("select count(*) from player_percentile_value")).isEqualTo(poolRows)
    }

    @Test
    @Order(4)
    fun `읽는 차례 견줌 - ID 키셋에 받은 시각 조건`() {
        // given
        val readFrom = REFERENCE_AT.minus(Duration.ofDays(TROPHY_WINDOW_DAYS.toLong()))
        val receivedAtOrderCounter = counter(REFERENCE_AT)
        val idOrderCounter = counter(REFERENCE_AT)

        // when
        val (receivedAtOrderCount, idOrderCount) =
            recorder("읽는 차례 견줌").use { recorder ->
                // 지금의 리더(받은 시각 키셋)를 먼저 읽는다. 뒤에 읽는 ID 차례가 캐시의 덕을 본다
                val byReceivedAt =
                    recorder.stage("읽기 · 세기 - 받은 시각 키셋") {
                        readAndCount(recorder = recorder, counter = receivedAtOrderCounter) { consume -> reader.read(readFrom, consume) }
                    }
                val byId =
                    recorder.stage("읽기 · 세기 - ID 키셋에 받은 시각 조건") {
                        readAndCount(recorder = recorder, counter = idOrderCounter) { consume -> readByIdOrder(readFrom, consume) }
                    }
                byReceivedAt to byId
            }

        // then
        assertThat(idOrderCount).isEqualTo(receivedAtOrderCount)
        assertThat(idOrderCount).isBetween((poolRows * 0.26).toLong(), (poolRows * 0.28).toLong() + 2L * SNAPSHOT_HOUR_ROWS)
        assertThat(idOrderCounter.counts().trophyDistribution(TROPHY_WINDOW_DAYS).denominator)
            .isEqualTo(receivedAtOrderCounter.counts().trophyDistribution(TROPHY_WINDOW_DAYS).denominator)
    }

    @Test
    @Order(5)
    fun `한 흐름 - 창에 풀 전체`() {
        // given
        rewindLatestHourIfSynced()

        // when
        val flow = runOneFlow(testName = "한 흐름 - 창에 풀 전체", readFromWindow = false)

        // then
        assertThat(flow.sync.updatedCount).isEqualTo(SNAPSHOT_HOUR_ROWS.toLong())
        assertThat(flow.readCount).isEqualTo(count("select count(*) from player_percentile_value"))
        assertThat(flow.readCount).isEqualTo(poolRows)
        assertGenerationWritten(flow)
    }

    @Test
    @Order(6)
    fun `키셋 조회의 실행 계획`() {
        // given
        val readFrom = timestamptz(REFERENCE_AT.minus(Duration.ofDays(TROPHY_WINDOW_DAYS.toLong())))
        val windowRows = count("select count(*) from player_percentile_value where received_at >= ?", readFrom)
        val valueKey =
            jdbcTemplate.queryForMap(
                "select received_at, collection_player_id from player_percentile_value where received_at >= ? " +
                    "order by received_at, collection_player_id offset ? limit 1",
                readFrom,
                windowRows / 2,
            )
        val snapshotKey =
            jdbcTemplate.queryForMap(
                "select received_at, collection_player_id from collection_player_snapshot " +
                    "order by received_at, collection_player_id offset ? limit 1",
                SNAPSHOT_HOUR_ROWS.toLong(),
            )
        val valueKeyReceivedAt = (valueKey["received_at"] as Timestamp).toInstant()
        val valueKeyId = (valueKey["collection_player_id"] as Number).toLong()
        val snapshotKeyReceivedAt = (snapshotKey["received_at"] as Timestamp).toInstant()
        val snapshotKeyId = (snapshotKey["collection_player_id"] as Number).toLong()

        // when
        val valueSql =
            PlayerPercentileMeasureStatementInspector
                .capture {
                    transactionRunner.run { _, _ ->
                        valueRepository.findAllRowsAfter(
                            receivedAt = valueKeyReceivedAt,
                            collectionPlayerId = valueKeyId,
                            limit = RECOUNT_PAGE_SIZE,
                        )
                    }
                }.single { it.contains("player_percentile_value") }
        val snapshotSql =
            PlayerPercentileMeasureStatementInspector
                .capture {
                    transactionRunner.run { entityManager, _ ->
                        snapshotRepository.findAllAfter(
                            receivedAt = snapshotKeyReceivedAt,
                            collectionPlayerId = snapshotKeyId,
                            limit = SYNC_PAGE_SIZE,
                        )
                        entityManager.clear()
                    }
                }.single { it.contains("collection_player_snapshot") }
        val valuePlan = explain(sql = valueSql, receivedAt = valueKeyReceivedAt, collectionPlayerId = valueKeyId, limit = RECOUNT_PAGE_SIZE)
        val snapshotPlan =
            explain(sql = snapshotSql, receivedAt = snapshotKeyReceivedAt, collectionPlayerId = snapshotKeyId, limit = SYNC_PAGE_SIZE)

        // then
        val valueReport = "findAllRowsAfter 키 receivedAt=$valueKeyReceivedAt id=$valueKeyId windowRows=$windowRows"
        val snapshotReport = "findAllAfter 키 receivedAt=$snapshotKeyReceivedAt id=$snapshotKeyId"
        recorder("키셋 조회의 실행 계획").use { recorder ->
            recorder.note(listOf(valueReport, "SQL: $valueSql", *valuePlan.toTypedArray()).joinToString("\n"))
            recorder.note(listOf(snapshotReport, "SQL: $snapshotSql", *snapshotPlan.toTypedArray()).joinToString("\n"))
        }
        assertIndexRangeWithoutSort(valuePlan)
        assertIndexRangeWithoutSort(snapshotPlan)
    }

    /** 옮기기와 고쳐 쓰기 없이 힙만 본다. 받은 시각을 기준 시각 앞 7일 안에 편 자료(문서 7절)에서 돈다. */
    @Test
    @Order(7)
    fun `한 흐름 - 가중해 세기 300만 줄`() {
        // given
        val readFrom = REFERENCE_AT.minus(Duration.ofDays(TROPHY_WINDOW_DAYS.toLong()))
        val sampleCounts = spreadSampleCounts(readFrom)
        val poolCounts = sampleCounts.mapValues { (_, sampleCount) -> sampleCount * POOL_ROWS_PER_SAMPLE }
        val counter =
            PlayerPercentileCounter(
                referenceAt = REFERENCE_AT,
                trophyWindowDays = TROPHY_WINDOW_DAYS,
                rankedWindowCapHours = RANKED_WINDOW_HOURS,
                trophyWeights = PlayerPercentileWeights.of(poolCounts = poolCounts, sampleCounts = sampleCounts),
            )

        // when
        val (counts, draft) =
            recorder("한 흐름 - 가중해 세기").use { recorder ->
                val counts =
                    recorder.stage("읽기 · 가중해 세기") {
                        readAndCount(recorder = recorder, counter = counter) { consume ->
                            reader.read(readFrom) { account -> consume(spreadStratum(account)) }
                        }
                        counter.counts()
                    }
                val draft =
                    recorder.stage("가중한 초안") {
                        PlayerPercentileGenerationPlanner.plan(
                            referenceAt = REFERENCE_AT,
                            counts = counts,
                            firstSeenAtBySeasonId = emptyMap(),
                            rankedWindowDivisor = RANKED_WINDOW_DIVISOR,
                            rankedWindowCapHours = RANKED_WINDOW_HOURS,
                            rankedWeightsOf = { hours ->
                                PlayerPercentileWeights.of(poolCounts = poolCounts, sampleCounts = counts.sampleCountsByStratum(hours))
                            },
                        )
                    }
                // 센 수와 초안을 뒤에서 읽으므로 둘 다 힙에 남은 채로 잰다
                recorder.liveHeapAfterGc("가중한 초안 뒤")
                val distributions = listOfNotNull(draft.trophy, draft.ranked) + draft.brawlerTrophies.values
                recorder.note(
                    "readCount=${counts.readCount} strata=${sampleCounts.keys.min()}..${sampleCounts.keys.max()} " +
                        "trophyGroups=${draft.trophyWeights.groups.size} rankedGroups=${draft.rankedWeights?.groups?.size} " +
                        "trophySample=${draft.trophy.sampleCount} trophyDenominator=${draft.trophy.denominator} " +
                        "rankedWindowHours=${draft.rankedWindow?.windowHours} rankedSample=${draft.ranked?.sampleCount} " +
                        "rankedDenominator=${draft.ranked?.denominator} distributionRows=${distributions.size} " +
                        "distributionValueCount=${distributions.sumOf { it.countsByValue.size }}",
                )
                counts to draft
            }

        // then
        assertThat(counts.readCount).isEqualTo(poolRows)
        assertThat(draft.brawlerTrophies).hasSize(PlayerPercentileMeasureValueGenerator.BRAWLER_TYPE_COUNT)
    }

    private fun recorder(testName: String) =
        PlayerPercentileMeasureRecorder(jdbcTemplate = jdbcTemplate, statistics = statistics, testName = testName)

    /** 앞 옮기기가 돌았으면(지점이 있으면) 가장 늦은 한 시간치 스냅샷의 값 줄의 받은 시각을 스냅샷보다 하루 앞으로 되돌린다. 지점은 지운다. */
    private fun rewindLatestHourIfSynced() {
        val synced = count("select count(*) from player_percentile_checkpoint") > 0
        if (synced) {
            jdbcTemplate.update(
                "update player_percentile_value v set received_at = s.received_at - interval '1 day' " +
                    "from collection_player_snapshot s where s.collection_player_id = v.collection_player_id and s.received_at >= ?",
                timestamptz(LATEST_HOUR_FROM),
            )
        }
        jdbcTemplate.update("delete from player_percentile_checkpoint")
    }

    private fun runOneFlow(
        testName: String,
        readFromWindow: Boolean,
    ): PlayerPercentileMeasureOneFlow {
        val previousGenerationRows = distributionWriter.ensurePreviousGeneration()
        recorder(testName).use { recorder ->
            val sync = recorder.stage("옮기기") { syncer.sync(syncFrom = LATEST_HOUR_FROM, overwrite = false) }
            val referenceAt = sync.syncedReceivedAt!!
            val readFrom = if (readFromWindow) referenceAt.minus(Duration.ofDays(TROPHY_WINDOW_DAYS.toLong())) else Instant.EPOCH
            val counter = counter(referenceAt)
            val counts =
                recorder.stage("읽기 · 세기") {
                    readAndCount(recorder = recorder, counter = counter) { consume -> reader.read(readFrom, consume) }
                    counter.counts()
                }
            recorder.liveHeapAfterGc("세기 뒤")
            val rankedSeasonId = PlayerPercentileMeasureSummary.currentRankedSeasonId(counts)
            val summaryLines =
                recorder.stage("요약") {
                    PlayerPercentileMeasureSummary.lines(
                        sync = sync,
                        counts = counts,
                        referenceAt = referenceAt,
                        trophyWindowDays = TROPHY_WINDOW_DAYS,
                        rankedSeasonId = rankedSeasonId,
                        rankedWindowHours = RANKED_WINDOW_HOURS,
                    )
                }
            val rows =
                recorder.stage("분포 묶음 JSON") {
                    distributionWriter.rowsOf(
                        counts = counts,
                        trophyWindowDays = TROPHY_WINDOW_DAYS,
                        rankedSeasonId = rankedSeasonId,
                        rankedWindowHours = RANKED_WINDOW_HOURS,
                    )
                }
            recorder.liveHeapAfterGc("JSON 뒤")
            val write = recorder.stage("세대 쓰기 · 정리") { distributionWriter.write(rows) }
            recorder.note(
                "옮기기 read=${sync.readCount} inserted=${sync.insertedCount} updated=${sync.updatedCount} skipped=${sync.skippedCount} " +
                    "readFrom=$readFrom readCount=${counts.readCount} summaryChars=${summaryLines.sumOf { it.length }} " +
                    "distributionRows=${rows.size} distributionJsonBytes=${rows.sumOf {
                        it.countsJson
                            .toByteArray()
                            .size
                            .toLong()
                    }} " +
                    "generation=${write.generationId} inserted=${write.insertedRows} deletedPrevious=${write.deletedRows}",
            )
            summaryLines.forEach { recorder.note("요약 $it") }
            return PlayerPercentileMeasureOneFlow(
                sync = sync,
                readFrom = timestamptz(readFrom),
                readCount = counts.readCount,
                expectedDistributionRows =
                    1 + (if (rankedSeasonId == null) 0 else 1) + counts.brawlerTrophyDistributions(TROPHY_WINDOW_DAYS).size,
                previousGenerationRows = previousGenerationRows,
                write = write,
            )
        }
    }

    /** 층의 가중치가 모두 1 인 카운터. 시드한 풀 ID(1~[poolRows])의 층을 모두 넣는다. */
    private fun counter(referenceAt: Instant): PlayerPercentileCounter {
        val rowCounts = (0..PlayerPercentileStratum.of(poolRows)).associateWith { PlayerPercentileStratum.SIZE }
        return PlayerPercentileCounter(
            referenceAt = referenceAt,
            trophyWindowDays = TROPHY_WINDOW_DAYS,
            rankedWindowCapHours = RANKED_WINDOW_HOURS,
            trophyWeights = PlayerPercentileWeights.of(poolCounts = rowCounts, sampleCounts = rowCounts),
        )
    }

    /** 층 → [spreadStratum] 으로 편 ID 의 창 안 표본 줄 수. */
    private fun spreadSampleCounts(readFrom: Instant): Map<Int, Long> =
        jdbcTemplate
            .query(
                "select collection_player_id * $STRATUM_SPREAD / ${PlayerPercentileStratum.SIZE}, count(*) from player_percentile_value " +
                    "where received_at > ? and received_at <= ? group by 1",
                RowMapper { resultSet, _ -> resultSet.getInt(1) to resultSet.getLong(2) },
                timestamptz(readFrom),
                timestamptz(REFERENCE_AT),
            ).toMap()

    /** 시드한 ID(1~300만)를 [STRATUM_SPREAD] 배 해 층 0~66 으로 편다. 줄마다 계정을 하나 더 만드는 것은 측정에만 있는 몫이다. */
    private fun spreadStratum(account: PlayerPercentileAccount) =
        PlayerPercentileAccount(
            collectionPlayerId = account.collectionPlayerId * STRATUM_SPREAD,
            receivedAt = account.receivedAt,
            found = account.found,
            trophies = account.trophies,
            highestTrophies = account.highestTrophies,
            expLevel = account.expLevel,
            brawlerCount = account.brawlerCount,
            victories3vs3 = account.victories3vs3,
            victoriesSolo = account.victoriesSolo,
            victoriesDuo = account.victoriesDuo,
            rankedSeasonId = account.rankedSeasonId,
            rankedRank = account.rankedRank,
            rankedElo = account.rankedElo,
            highestSeasonRankedElo = account.highestSeasonRankedElo,
            trophiesByBrawlerId = account.trophiesByBrawlerId,
        )

    private fun assertGenerationWritten(flow: PlayerPercentileMeasureOneFlow) {
        assertThat(flow.expectedDistributionRows).isBetween(2, 2 + PlayerPercentileMeasureValueGenerator.BRAWLER_TYPE_COUNT)
        assertThat(flow.write.insertedRows).isEqualTo(flow.expectedDistributionRows)
        assertThat(distributionWriter.countRowsOf(flow.write.generationId)).isEqualTo(flow.expectedDistributionRows)
        assertThat(flow.write.deletedRows).isEqualTo(flow.previousGenerationRows)
        assertThat(distributionWriter.countRowsOtherThan(flow.write.generationId)).isZero()
    }

    /** [read] 가 넘기는 계정을 [counter] 에 넣고 쪽마다 힙을 읽는다. 읽은 줄 수를 돌려준다. */
    private fun readAndCount(
        recorder: PlayerPercentileMeasureRecorder,
        counter: PlayerPercentileCounter,
        read: ((PlayerPercentileAccount) -> Unit) -> Long,
    ): Long {
        var readCount = 0L
        return read { account ->
            counter.add(account)
            readCount++
            if (readCount % RECOUNT_PAGE_SIZE == 0L) recorder.sampleHeap()
        }
    }

    /** 견줌용. 리더와 같은 열을 쪽마다 한 트랜잭션에서 읽되 ID 차례로 읽고 받은 시각은 조건으로만 건다. */
    private fun readByIdOrder(
        readFrom: Instant,
        consume: (PlayerPercentileAccount) -> Unit,
    ): Long {
        var readCount = 0L
        var startCollectionPlayerId = 0L
        while (true) {
            val rows =
                transactionRunner.run { _, queryFactory ->
                    queryFactory
                        .select(
                            Projections.constructor(
                                PlayerPercentileValueRow::class.java,
                                playerPercentileValueEntity.collectionPlayerId,
                                playerPercentileValueEntity.receivedAt,
                                playerPercentileValueEntity.result,
                                playerPercentileValueEntity.trophies,
                                playerPercentileValueEntity.highestTrophies,
                                playerPercentileValueEntity.expLevel,
                                playerPercentileValueEntity.brawlerCount,
                                playerPercentileValueEntity.victories3vs3,
                                playerPercentileValueEntity.victoriesSolo,
                                playerPercentileValueEntity.victoriesDuo,
                                playerPercentileValueEntity.rankedSeasonId,
                                playerPercentileValueEntity.rankedRank,
                                playerPercentileValueEntity.rankedElo,
                                playerPercentileValueEntity.highestSeasonRankedElo,
                                playerPercentileValueEntity.brawlerTrophies,
                            ),
                        ).from(playerPercentileValueEntity)
                        .where(
                            playerPercentileValueEntity.collectionPlayerId.gt(startCollectionPlayerId),
                            playerPercentileValueEntity.receivedAt.goe(readFrom),
                        ).orderBy(playerPercentileValueEntity.collectionPlayerId.asc())
                        .limit(RECOUNT_PAGE_SIZE)
                        .fetch()
                }
            if (rows.isEmpty()) return readCount
            rows.forEach { row ->
                consume(toAccount(row))
                readCount++
            }
            startCollectionPlayerId = rows.last().collectionPlayerId
        }
    }

    private fun toAccount(row: PlayerPercentileValueRow) =
        PlayerPercentileAccount(
            collectionPlayerId = row.collectionPlayerId,
            receivedAt = row.receivedAt,
            found = row.result == CollectionPlayerSnapshotResult.FOUND,
            trophies = row.trophies ?: 0,
            highestTrophies = row.highestTrophies ?: 0,
            expLevel = row.expLevel ?: 0,
            brawlerCount = row.brawlerCount ?: 0,
            victories3vs3 = row.victories3vs3 ?: 0,
            victoriesSolo = row.victoriesSolo ?: 0,
            victoriesDuo = row.victoriesDuo ?: 0,
            rankedSeasonId = row.rankedSeasonId ?: 0,
            rankedRank = row.rankedRank ?: 0,
            rankedElo = row.rankedElo ?: 0,
            highestSeasonRankedElo = row.highestSeasonRankedElo ?: 0,
            trophiesByBrawlerId = row.brawlerTrophies ?: emptyMap(),
        )

    /**
     * Hibernate 가 낸 SQL 에 같은 매개변수를 넣어 `EXPLAIN (ANALYZE, BUFFERS)` 로 돌린다. 머리의 주석은 떼어 낸다.
     * 매개변수는 (받은 시각 이상, 받은 시각 초과, ID 초과, 줄 수) 차례다.
     */
    private fun explain(
        sql: String,
        receivedAt: Instant,
        collectionPlayerId: Long,
        limit: Long,
    ): List<String> {
        val statementSql = sql.replace(Regex("/\\*.*?\\*/", RegexOption.DOT_MATCHES_ALL), "").trim()
        val parameterCount = statementSql.count { it == '?' }
        check(parameterCount == 4) { "매개변수가 4개가 아니다($parameterCount): $statementSql" }
        return jdbcTemplate.query(
            "explain (analyze, buffers) $statementSql",
            PreparedStatementSetter { statement ->
                statement.setObject(1, timestamptz(receivedAt))
                statement.setObject(2, timestamptz(receivedAt))
                statement.setLong(3, collectionPlayerId)
                statement.setInt(4, limit.toInt())
            },
            RowMapper { resultSet, _ -> resultSet.getString(1) },
        )
    }

    private fun assertIndexRangeWithoutSort(plan: List<String>) {
        assertThat(plan).anySatisfy { line ->
            assertThat(line).contains("Index Cond:")
            assertThat(line).contains("received_at")
        }
        assertThat(plan).noneMatch { SORT_NODE.containsMatchIn(it) }
    }

    private fun count(
        sql: String,
        vararg args: Any,
    ): Long = jdbcTemplate.queryForObject(sql, Long::class.java, *args)!!

    companion object {
        private const val TROPHY_WINDOW_DAYS = 7

        /** 첫 실행이라 시즌이 처음 보인 때를 모른다. 창은 상한이다. */
        private const val RANKED_WINDOW_HOURS = 24

        /** 경쟁전 창을 나누는 수(설정의 기본값). */
        private const val RANKED_WINDOW_DIVISOR = 4

        /** 가중해 세기에서 시드한 ID 에 곱하는 수. 300만 줄이 층 67개로 퍼진다. */
        private const val STRATUM_SPREAD = 11L

        /** 가중해 세기에서 표본 한 줄이 대표하는 풀의 줄 수. */
        private const val POOL_ROWS_PER_SAMPLE = 5L
        private const val SYNC_PAGE_SIZE = 1_000L
        private val SORT_NODE = Regex("^\\s*(->\\s*)?(Incremental )?Sort\\b")
    }
}
