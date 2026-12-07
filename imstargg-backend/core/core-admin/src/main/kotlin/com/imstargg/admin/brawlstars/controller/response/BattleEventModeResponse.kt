package com.imstargg.admin.brawlstars.controller.response

import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.core.enums.Language

data class BattleEventModeResponse(
    val brawlStarsId: Long,
    val brawlStarsName: String,
    val names: Map<Language, String>,
    val iconImageUrl: String?,
    /** 통계 수집 유형. 없으면 수집하지 않는다. 응답을 합치는 컨트롤러가 채운다. */
    val collectionType: CollectionEventModeType? = null,
)
