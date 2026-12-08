package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.collection.CollectionEventModeTypes
import com.imstargg.api.brawlstars.domain.event.BattleEventMode
import com.imstargg.api.brawlstars.domain.event.BattleEventModeColor
import com.imstargg.core.enums.BattleEventModeResultType

data class BattleEventModeResponse(
    val id: Long,
    val name: MessagesResponse,
    val iconImageUrl: String?,
    /** 통계 수집 유형. 통계를 모으지 않는 모드는 본래 결과형이어도 null. */
    val resultType: BattleEventModeResultType?,
    /** 디자인 시스템 모드 색 키(`data-mode`). 색을 정하지 않은 모드는 null. */
    val colorKey: String?,
) {
    companion object {
        /** 이벤트 모드 모델에는 수집 유형이 없어, 같은 brawlstars 의 [CollectionEventModeTypes] 에서 붙인다. */
        fun of(
            mode: BattleEventMode,
            collectionEventModeTypes: CollectionEventModeTypes,
        ) = BattleEventModeResponse(
            id = mode.id.value,
            name = MessagesResponse.of(mode.name),
            iconImageUrl = mode.iconImageUrl,
            resultType = collectionEventModeTypes.resultTypeOf(mode.id),
            colorKey = BattleEventModeColor.colorKeyOf(mode.id),
        )
    }
}
