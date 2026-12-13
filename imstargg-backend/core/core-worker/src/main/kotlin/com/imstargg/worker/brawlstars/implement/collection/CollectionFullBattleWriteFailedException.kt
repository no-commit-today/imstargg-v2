package com.imstargg.worker.brawlstars.implement.collection

/**
 * 전체 수집 전투를 넣지 못했을 때, 그때까지 한 번 이상 다시 했거나 재시도를 다 썼으면 던진다. [retryCount] 는 그때까지 다시 한
 * 수(재시도를 다 썼으면 2), cause 는 마지막 예외다.
 */
class CollectionFullBattleWriteFailedException(
    val retryCount: Int,
    cause: Throwable,
) : RuntimeException("전체 수집 전투를 ${retryCount}번 다시 하고도 넣지 못했다", cause)
