package com.imstargg.worker.brawlstars.schedule.collection

import com.imstargg.worker.brawlstars.application.collection.CollectionPlayerSnapshotRefreshService
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

@Component
@ConditionalOnProperty(prefix = "app.schedule.collection-player-snapshot-refresh", name = ["enabled"], havingValue = "true")
class CollectionPlayerSnapshotRefreshScheduler(
    private val collectionPlayerSnapshotRefreshService: CollectionPlayerSnapshotRefreshService,
) {
    @Scheduled(fixedRateString = "\${app.schedule.collection-player-snapshot-refresh.interval}")
    fun refresh() {
        try {
            collectionPlayerSnapshotRefreshService.refresh()
        } catch (e: Exception) {
            log.warn(e) { "[플레이어 스냅샷 수집] 틱을 넘기지 못했다" }
        }
    }

    @Scheduled(fixedRateString = "\${app.schedule.collection-player-snapshot-refresh.summary-interval}")
    fun logSummary() {
        try {
            collectionPlayerSnapshotRefreshService.logSummary()
        } catch (e: Exception) {
            log.warn(e) { "[플레이어 스냅샷 수집] 요약을 남기지 못했다" }
        }
    }
}
