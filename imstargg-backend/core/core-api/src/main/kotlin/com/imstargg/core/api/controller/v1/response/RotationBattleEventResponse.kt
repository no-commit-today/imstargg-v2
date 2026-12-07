package com.imstargg.core.api.controller.v1.response

import com.imstargg.core.domain.brawlstars.event.RotationBattleEvent
import com.imstargg.core.domain.statistics.CollectionEventModeTypes
import java.time.Instant

data class RotationBattleEventResponse(
    val event: BattleEventResponse,
    val startTime: Instant,
    val endTime: Instant,
) {
    companion object {
        fun of(
            rotationBattleEvent: RotationBattleEvent,
            collectionEventModeTypes: CollectionEventModeTypes,
        ) = RotationBattleEventResponse(
            event = BattleEventResponse.of(rotationBattleEvent.event, collectionEventModeTypes),
            startTime = rotationBattleEvent.startTime,
            endTime = rotationBattleEvent.endTime,
        )
    }
}
