package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.batch.statistics.implement.StatsJobNames
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

/**
 * 플레이어 백분위 잡의 요약([PlayerPercentileSummary])을 남긴다. 갈래마다 info 한 줄이라 로그 검색에서 갈래로 거를 수 있다.
 * 표본이 적은 옛 층([PlayerPercentileSummary.lowSampleStrata])이 있으면 warn 한 줄을 더 남긴다.
 */
@Component
class PlayerPercentileSummaryLogger {
    fun log(
        sync: PlayerPercentileSyncResult,
        recount: PlayerPercentileRecountResult,
    ) {
        PlayerPercentileSummary.lines(sync = sync, recount = recount).forEach { line -> log.info { line } }
        val lowSampleStrata = PlayerPercentileSummary.lowSampleStrata(recount)
        if (lowSampleStrata.isEmpty()) return
        val strata = lowSampleStrata.entries.joinToString(",") { (stratum, sampleCount) -> "$stratum:$sampleCount" }
        log.warn { "[$JOB_NAME] 표본이 적은 층이 있다. 옛 계정을 거의 받지 못하고 있을 수 있다 - strata=$strata" }
    }

    companion object {
        private const val JOB_NAME = StatsJobNames.PLAYER_PERCENTILE_JOB
    }
}
