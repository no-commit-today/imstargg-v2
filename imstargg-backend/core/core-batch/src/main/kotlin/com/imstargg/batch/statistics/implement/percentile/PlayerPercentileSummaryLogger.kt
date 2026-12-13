package com.imstargg.batch.statistics.implement.percentile

import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

/**
 * 플레이어 백분위 잡의 요약([PlayerPercentileSummary])을 남긴다. 갈래마다 info 한 줄이라 로그 검색에서 갈래로 거를 수 있다.
 */
@Component
class PlayerPercentileSummaryLogger {
    fun log(
        sync: PlayerPercentileSyncResult,
        recount: PlayerPercentileRecountResult,
    ) {
        PlayerPercentileSummary.lines(sync = sync, recount = recount).forEach { line -> log.info { line } }
    }
}
