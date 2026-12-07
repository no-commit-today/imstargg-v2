package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.collection.CollectionEventModeTypes
import com.imstargg.api.brawlstars.domain.event.BattleEvent

data class BattleEventResponse(
    val id: Long,
    val mode: BattleEventModeResponse?,
    val mapName: MessagesResponse,
    /** 게임 API 가 주는 맵 이름. [mapName] 에 고를 언어가 없을 때 화면이 마지막으로 쓴다. */
    val brawlStarsMapName: String?,
    val mapImageUrl: String?,
) {
    companion object {
        fun of(
            event: BattleEvent,
            collectionEventModeTypes: CollectionEventModeTypes,
        ) = BattleEventResponse(
            id = event.id.value,
            mode = event.mode?.let { BattleEventModeResponse.of(it, collectionEventModeTypes) },
            mapName = MessagesResponse.of(event.mapName),
            brawlStarsMapName = event.brawlStarsMapName,
            mapImageUrl = event.mapImageUrl,
        )
    }
}
