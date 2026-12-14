package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleFilterCounts

/** 통계 집계 한 번의 결과. [insertedCount] 는 새로 넣은 헤더 수(순위형 + 결과형)다. */
data class CollectionBattleAggregateResult(
    val insertedCount: Int,
    val filterCounts: CollectionBattleFilterCounts,
)
