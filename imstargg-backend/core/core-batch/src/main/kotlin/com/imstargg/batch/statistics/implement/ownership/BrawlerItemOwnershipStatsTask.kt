package com.imstargg.batch.statistics.implement.ownership

import com.imstargg.batch.statistics.implement.StatsJobNames
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

@Component
class BrawlerItemOwnershipStatsTask(
    private val reader: BrawlerItemOwnershipStatsReader,
    private val writer: BrawlerItemOwnershipStatsWriter,
) {
    fun rebuild() {
        log.info { "[$JOB_NAME] 시작" }

        val aggregator = BrawlerItemOwnershipStatsAggregator()
        var totalSnapshots = 0L
        val totalRead =
            reader.read { snapshots ->
                snapshots.forEach { aggregator.add(it) }
                totalSnapshots += snapshots.size
                log.debug { "[$JOB_NAME] 읽기 진행 - 누적 브롤러: ${totalSnapshots}건" }
            }

        val result = aggregator.toResult()
        writer.write(result)

        log.info {
            "[$JOB_NAME] 완료 - 표시된 풀의 등록 플레이어: ${totalRead}명, 집계: ${result.totalEntityCount}건 " +
                "(기어: ${result.gears.size}, 가젯: ${result.gadgets.size}, 스타파워: ${result.starPowers.size}, " +
                "하이퍼차지: ${result.hyperCharges.size}, 버피: ${result.buffies.size})"
        }
    }

    companion object {
        private const val JOB_NAME = StatsJobNames.BRAWLER_ITEM_OWNERSHIP_STATS_JOB
    }
}
