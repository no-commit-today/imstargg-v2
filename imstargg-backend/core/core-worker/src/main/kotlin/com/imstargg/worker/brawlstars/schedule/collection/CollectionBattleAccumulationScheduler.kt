package com.imstargg.worker.brawlstars.schedule.collection

import com.imstargg.worker.brawlstars.application.collection.CollectionBattleAccumulationService
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

@Component
@ConditionalOnProperty(prefix = "app.schedule.collection-battle", name = ["enabled"], havingValue = "true")
class CollectionBattleAccumulationScheduler(
    private val collectionBattleAccumulationService: CollectionBattleAccumulationService,
) {
    @Scheduled(fixedRateString = "\${app.schedule.collection-battle.interval}")
    fun accumulate() {
        collectionBattleAccumulationService.accumulate()
    }

    // 스케줄 스레드가 하나라 여기서 던지면 다른 스케줄도 함께 밀린다 — 삼키고 경고만 남긴다
    @Scheduled(fixedRateString = "\${app.schedule.collection-battle.summary-interval}")
    fun logSummary() {
        try {
            collectionBattleAccumulationService.logSummary()
        } catch (e: Exception) {
            log.warn(e) { "[배틀 통계 축적] 요약을 남기지 못했다" }
        }
    }
}
