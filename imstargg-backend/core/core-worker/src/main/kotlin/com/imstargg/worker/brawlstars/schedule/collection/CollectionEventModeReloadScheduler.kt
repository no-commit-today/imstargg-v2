package com.imstargg.worker.brawlstars.schedule.collection

import com.imstargg.worker.brawlstars.implement.collection.CollectionEventModeSnapshot
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

@Component
@ConditionalOnProperty(prefix = "app.schedule.collection-event-mode-reload", name = ["enabled"], havingValue = "true")
class CollectionEventModeReloadScheduler(
    private val collectionEventModeSnapshot: CollectionEventModeSnapshot,
) {
    @Scheduled(
        fixedDelayString = "\${app.schedule.collection-event-mode-reload.interval}",
        initialDelayString = "\${app.schedule.collection-event-mode-reload.interval}",
    )
    fun reload() {
        try {
            collectionEventModeSnapshot.reload()
        } catch (e: Exception) {
            log.warn(e) { "통계 수집 모드 다시 읽기 실패, 이전 목록을 유지한다" }
        }
    }
}
