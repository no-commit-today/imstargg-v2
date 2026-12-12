package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.batch.statistics.implement.StatsJobNames
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import java.time.Instant

private val log = KotlinLogging.logger {}

/**
 * 플레이어 백분위 잡의 한 번(`docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.5). 스냅샷을 값 테이블로 옮기고,
 * 옮긴 지점을 기준 시각으로 다시 세어 한 세대를 낸다.
 *
 * `@Transactional` 을 걸지 않는다. 옮기기 · 다시 세기 · 쓰기가 저마다 트랜잭션을 열고 닫는다([PlayerPercentileValueSyncer]).
 */
@Component
class PlayerPercentileTask(
    private val syncer: PlayerPercentileValueSyncer,
    private val recounter: PlayerPercentileRecounter,
    private val summaryLogger: PlayerPercentileSummaryLogger,
) {
    /**
     * 옮기기가 실패하면 그대로 던진다. 다시 세지 않으므로 앞 세대가 그대로 읽힌다.
     * 옮긴 스냅샷이 한 줄도 없으면(기준 시각이 없다) 세대를 내지 않고 요약도 남기지 않는다.
     * 세대를 냈으면 요약 로그([PlayerPercentileSummary])를 남긴다.
     *
     * @param syncFrom 지점 대신 여기서부터 옮긴다.
     * @param overwrite 받은 시각이 같은 값 줄도 고쳐 쓴다.
     */
    fun execute(
        syncFrom: Instant?,
        overwrite: Boolean,
    ) {
        log.info { "[$JOB_NAME] 시작 - syncFrom=$syncFrom, overwrite=$overwrite" }
        val syncResult = syncer.sync(syncFrom = syncFrom, overwrite = overwrite)
        val referenceAt = syncResult.syncedReceivedAt
        if (referenceAt == null) {
            log.info { "[$JOB_NAME] 옮긴 스냅샷이 한 줄도 없어 기준 시각이 없다. 세대를 내지 않고 끝낸다" }
            return
        }
        val recountResult = recounter.recount(referenceAt)
        summaryLogger.log(sync = syncResult, recount = recountResult)
        log.info { "[$JOB_NAME] 완료 - generationId=${recountResult.generationId}, referenceAt=$referenceAt" }
    }

    companion object {
        private const val JOB_NAME = StatsJobNames.PLAYER_PERCENTILE_JOB
    }
}
