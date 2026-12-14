package com.imstargg.worker.brawlstars.implement.collection

/**
 * 전체 수집 전투를 넣지 못했을 때 던진다. 한 번 이상 다시 한 뒤 실패했거나, 재시도를 다 썼거나, 재시도를 기다리다 인터럽트됐을 때다.
 * [retryCount] 는 그때까지 다시 한 수(재시도를 다 썼으면 2, 첫 쉼에서 인터럽트됐으면 0), cause 는 마지막 DB 예외다.
 * [interrupted] 면 재시도를 기다리다 인터럽트된 것이다(인터럽트 예외는 suppressed 로 붙는다).
 */
class CollectionFullBattleWriteFailedException(
    val retryCount: Int,
    cause: Throwable,
    val interrupted: Boolean = false,
) : RuntimeException(message(retryCount, interrupted), cause) {
    private companion object {
        fun message(
            retryCount: Int,
            interrupted: Boolean,
        ): String =
            if (interrupted) {
                "전체 수집 전투를 넣지 못하고 재시도를 기다리다 인터럽트됐다(다시 한 수 $retryCount)"
            } else {
                "전체 수집 전투를 ${retryCount}번 다시 하고도 넣지 못했다"
            }
    }
}
