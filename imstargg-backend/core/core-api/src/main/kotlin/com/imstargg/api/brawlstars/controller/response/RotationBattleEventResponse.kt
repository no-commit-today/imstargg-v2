package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.collection.CollectionEventModeTypes
import com.imstargg.api.brawlstars.domain.event.RotationBattleEvent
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
