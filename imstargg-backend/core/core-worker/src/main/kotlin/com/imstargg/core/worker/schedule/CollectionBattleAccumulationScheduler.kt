package com.imstargg.core.worker.schedule

import com.imstargg.core.worker.application.stats.CollectionBattleAccumulationService
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

@Component
@ConditionalOnProperty(prefix = "app.schedule.collection-battle", name = ["enabled"], havingValue = "true")
class CollectionBattleAccumulationScheduler(
    private val collectionBattleAccumulationService: CollectionBattleAccumulationService,
) {
    @Scheduled(fixedRateString = "\${app.schedule.collection-battle.interval}")
    fun accumulate() {
        collectionBattleAccumulationService.accumulate()
    }
}
