package com.imstargg.worker.brawlstars.domain

/**
 * 플레이어 동기화의 결과. 부르는 쪽은 공식 API 의 예외 대신 이것으로 갈린다.
 */
sealed interface PlayerSyncResult {
    /** 반영했다. [newBattles] 는 이번에 새로 저장한 전투다 */
    data class Synced(
        val newBattles: List<Battle>,
    ) : PlayerSyncResult

    /** 공식 API 에 플레이어가 없다(404). 플레이어를 삭제로 표시했다 */
    data object NotFound : PlayerSyncResult

    /** 공식 API 가 점검 중이다(503). 점검을 자동으로 등록했다 */
    data object UnderMaintenance : PlayerSyncResult
}
