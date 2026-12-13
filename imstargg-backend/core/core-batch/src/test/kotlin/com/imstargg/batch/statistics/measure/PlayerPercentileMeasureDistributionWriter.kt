package com.imstargg.batch.statistics.measure

import com.fasterxml.jackson.databind.ObjectMapper
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounts
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileDistribution
import com.imstargg.batch.statistics.measure.PlayerPercentileMeasureDatabase.DISTRIBUTION_TABLE
import com.imstargg.core.enums.PlayerPercentileMetric
import java.util.SplittableRandom
import java.util.TreeMap
import javax.sql.DataSource

/**
 * 세대 쓰기의 대역. 분포 엔티티(Task 6)가 아직 없어 측정 DB 에만 둔 대역 테이블에 네이티브 SQL 로 쓴다.
 * 모양은 Task 8 의 쓰기와 같다. 한 트랜잭션에서 새 세대의 줄을 넣고, 앞 세대의 줄을 ID 만 읽어 ID 로 지운다.
 * Hibernate 를 거치지 않으므로 Task 8 의 쓰기와 시간이 같지 않다.
 */
class PlayerPercentileMeasureDistributionWriter(
    private val dataSource: DataSource,
) {
    private val objectMapper = ObjectMapper()

    /** 총 트로피 한 줄, 경쟁전 0~1줄, 브롤러마다 한 줄. */
    fun rowsOf(
        counts: PlayerPercentileCounts,
        trophyWindowDays: Int,
        rankedSeasonId: Int?,
        rankedWindowHours: Int,
    ): List<PlayerPercentileMeasureDistributionRow> {
        val rows =
            mutableListOf(
                rowOf(
                    metric = PlayerPercentileMetric.TROPHY,
                    brawlerBrawlStarsId = 0L,
                    distribution = counts.trophyDistribution(trophyWindowDays),
                ),
            )
        if (rankedSeasonId != null) {
            rows +=
                rowOf(
                    metric = PlayerPercentileMetric.RANKED,
                    brawlerBrawlStarsId = 0L,
                    distribution = counts.rankedDistribution(rankedSeasonId, rankedWindowHours),
                )
        }
        counts.brawlerTrophyDistributions(trophyWindowDays).forEach { (brawlerId, distribution) ->
            rows += rowOf(metric = PlayerPercentileMetric.BRAWLER_TROPHY, brawlerBrawlStarsId = brawlerId, distribution = distribution)
        }
        return rows
    }

    /** 대역 테이블이 비어 있으면 앞 세대 한 벌(111줄)을 넣는다. 묶음은 총 트로피 15만, 경쟁전 1.2만, 브롤러마다 3,300 가지 값이다. */
    fun ensurePreviousGeneration(): Int {
        val existingRows = countRows()
        if (existingRows > 0) return existingRows
        val random = SplittableRandom(20_261_211L)
        val rows = mutableListOf<PlayerPercentileMeasureDistributionRow>()
        rows += syntheticRow(metric = PlayerPercentileMetric.TROPHY, brawlerBrawlStarsId = 0L, valueCount = 150_000, random = random)
        rows += syntheticRow(metric = PlayerPercentileMetric.RANKED, brawlerBrawlStarsId = 0L, valueCount = 12_000, random = random)
        for (i in 0 until PlayerPercentileMeasureValueGenerator.BRAWLER_TYPE_COUNT) {
            val brawlerId = PlayerPercentileMeasureValueGenerator.FIRST_BRAWLER_ID + i
            rows +=
                syntheticRow(
                    metric = PlayerPercentileMetric.BRAWLER_TROPHY,
                    brawlerBrawlStarsId = brawlerId,
                    valueCount = 3_300,
                    random = random,
                )
        }
        return write(rows).insertedRows
    }

    fun write(rows: List<PlayerPercentileMeasureDistributionRow>): PlayerPercentileMeasureGenerationWrite =
        dataSource.connection.use { connection ->
            connection.autoCommit = false
            try {
                val generationId =
                    connection.createStatement().use { statement ->
                        statement
                            .executeQuery("select coalesce(max(player_percentile_generation_id), 0) + 1 from $DISTRIBUTION_TABLE")
                            .use { resultSet ->
                                resultSet.next()
                                resultSet.getLong(1)
                            }
                    }
                connection
                    .prepareStatement(
                        "insert into $DISTRIBUTION_TABLE " +
                            "(player_percentile_generation_id, metric, brawler_brawlstars_id, denominator, counts) " +
                            "values (?, ?, ?, ?, ?::jsonb)",
                    ).use { statement ->
                        rows.forEach { row ->
                            statement.setLong(1, generationId)
                            statement.setString(2, row.metric)
                            statement.setLong(3, row.brawlerBrawlStarsId)
                            statement.setLong(4, row.denominator)
                            statement.setString(5, row.countsJson)
                            statement.addBatch()
                        }
                        statement.executeBatch()
                    }
                // 지울 줄은 묶음을 읽지 않고 ID 만 읽는다
                val previousIds =
                    connection
                        .prepareStatement(
                            "select player_percentile_distribution_id from $DISTRIBUTION_TABLE where player_percentile_generation_id <> ?",
                        ).use { statement ->
                            statement.setLong(1, generationId)
                            statement.executeQuery().use { resultSet ->
                                val ids = mutableListOf<Long>()
                                while (resultSet.next()) ids += resultSet.getLong(1)
                                ids
                            }
                        }
                val deletedRows =
                    if (previousIds.isEmpty()) {
                        0
                    } else {
                        val placeholders = previousIds.joinToString(",") { "?" }
                        connection
                            .prepareStatement("delete from $DISTRIBUTION_TABLE where player_percentile_distribution_id in ($placeholders)")
                            .use { statement ->
                                previousIds.forEachIndexed { index, id -> statement.setLong(index + 1, id) }
                                statement.executeUpdate()
                            }
                    }
                connection.commit()
                PlayerPercentileMeasureGenerationWrite(
                    generationId = generationId,
                    insertedRows = rows.size,
                    deletedRows = deletedRows,
                )
            } catch (e: Exception) {
                connection.rollback()
                throw e
            }
        }

    fun countRows(): Int = count("select count(*) from $DISTRIBUTION_TABLE")

    fun countRowsOf(generationId: Long): Int =
        count("select count(*) from $DISTRIBUTION_TABLE where player_percentile_generation_id = $generationId")

    fun countRowsOtherThan(generationId: Long): Int =
        count("select count(*) from $DISTRIBUTION_TABLE where player_percentile_generation_id <> $generationId")

    private fun count(sql: String): Int =
        dataSource.connection.use { connection ->
            connection.createStatement().use { statement ->
                statement.executeQuery(sql).use { resultSet ->
                    resultSet.next()
                    resultSet.getInt(1)
                }
            }
        }

    private fun rowOf(
        metric: PlayerPercentileMetric,
        brawlerBrawlStarsId: Long,
        distribution: PlayerPercentileDistribution,
    ) = PlayerPercentileMeasureDistributionRow(
        metric = metric.name,
        brawlerBrawlStarsId = brawlerBrawlStarsId,
        denominator = distribution.denominator,
        countsJson = objectMapper.writeValueAsString(distribution.countsByValue),
    )

    private fun syntheticRow(
        metric: PlayerPercentileMetric,
        brawlerBrawlStarsId: Long,
        valueCount: Int,
        random: SplittableRandom,
    ): PlayerPercentileMeasureDistributionRow {
        val countsByValue = TreeMap<Int, Long>()
        for (value in 0 until valueCount) countsByValue[value] = random.nextLong(1, 1_000)
        return rowOf(metric = metric, brawlerBrawlStarsId = brawlerBrawlStarsId, distribution = PlayerPercentileDistribution(countsByValue))
    }
}
