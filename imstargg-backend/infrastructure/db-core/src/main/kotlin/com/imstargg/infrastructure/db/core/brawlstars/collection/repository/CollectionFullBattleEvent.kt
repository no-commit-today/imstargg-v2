package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

/** 전체 수집 전투에 나온 이벤트. 맵은 응답에 없을 수 있다. */
data class CollectionFullBattleEvent(
    val eventBrawlStarsId: Long,
    val eventModeBrawlStarsId: Long,
    val eventMap: String?,
)
