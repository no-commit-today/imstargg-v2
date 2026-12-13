package com.imstargg.worker.brawlstars.implement.collection

/** 재시도를 다 써도 전체 수집 전투를 넣지 못했을 때 던진다. [retryCount] 는 다 쓴 재시도의 수, cause 는 마지막 예외다. */
class CollectionFullBattleWriteFailedException(
    val retryCount: Int,
    cause: Throwable,
) : RuntimeException("전체 수집 전투를 ${retryCount}번 다시 해도 넣지 못했다", cause)
