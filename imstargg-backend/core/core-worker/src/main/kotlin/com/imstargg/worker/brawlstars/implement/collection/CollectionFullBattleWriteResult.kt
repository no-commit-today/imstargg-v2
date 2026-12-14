package com.imstargg.worker.brawlstars.implement.collection

/** 전체 수집 전투 넣기 한 번의 결과. [retryCount] 는 성공하기까지 다시 한 수다. */
data class CollectionFullBattleWriteResult(
    val insertedCount: Int,
    val retryCount: Int,
)
