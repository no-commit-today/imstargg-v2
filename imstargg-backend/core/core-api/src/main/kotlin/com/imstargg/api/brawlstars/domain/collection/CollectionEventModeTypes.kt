package com.imstargg.api.brawlstars.domain.collection

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.core.enums.CollectionEventModeType

/**
 * 통계를 수집하는 이벤트 모드와 그 수집 유형의 목록.
 * 목록에 없는 모드는 통계를 모으지 않는다.
 */
class CollectionEventModeTypes(
    private val typesByModeId: Map<BrawlStarsId, CollectionEventModeType>,
) {
    /** 모드의 통계 수집 유형. 통계를 모으지 않는 모드는 본래 결과형이어도 null. */
    fun resultTypeOf(modeId: BrawlStarsId): BattleEventModeResultType? = typesByModeId[modeId]?.resultType
}
