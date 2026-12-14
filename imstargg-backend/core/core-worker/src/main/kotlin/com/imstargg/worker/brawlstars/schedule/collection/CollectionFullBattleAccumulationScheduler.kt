package com.imstargg.worker.brawlstars.schedule.collection

import com.imstargg.worker.brawlstars.application.collection.CollectionFullBattleAccumulationService
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

@Component
@ConditionalOnProperty(prefix = "app.schedule.collection-full-battle", name = ["enabled"], havingValue = "true")
class CollectionFullBattleAccumulationScheduler(
    private val collectionFullBattleAccumulationService: CollectionFullBattleAccumulationService,
) {
    @Scheduled(fixedRateString = "\${app.schedule.collection-full-battle.interval}")
    fun accumulate() {
        try {
            collectionFullBattleAccumulationService.accumulate()
        } catch (e: Exception) {
            log.warn(e) { "[전체 전투 수집] 틱을 넘기지 못했다" }
        }
    }

    @Scheduled(fixedRateString = "\${app.schedule.collection-full-battle.summary-interval}")
    fun logSummary() {
        try {
            collectionFullBattleAccumulationService.logSummary()
        } catch (e: Exception) {
            log.warn(e) { "[전체 전투 수집] 요약을 남기지 못했다" }
        }
    }
}
