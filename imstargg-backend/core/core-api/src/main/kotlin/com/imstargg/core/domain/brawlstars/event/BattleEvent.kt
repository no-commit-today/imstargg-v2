package com.imstargg.core.domain.brawlstars.event

import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.core.domain.brawlstars.Messages

/**
 * [brawlStarsMapName] 은 게임 API 가 주는 맵 이름이다. 이름 메시지 없이 등록된 이벤트도 있어
 * 화면이 마지막에 기댈 이름으로 함께 싣는다. `map_name` 이 null 인 이벤트는 둘 다 비어 있다.
 */
data class BattleEvent(
    val id: BrawlStarsId,
    val mode: BattleEventMode?,
    val mapName: Messages,
    val brawlStarsMapName: String?,
    val mapImageUrl: String?,
)
