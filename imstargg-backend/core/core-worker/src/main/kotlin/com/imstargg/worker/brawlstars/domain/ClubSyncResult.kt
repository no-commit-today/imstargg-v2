package com.imstargg.worker.brawlstars.domain

/**
 * 클럽 동기화의 결과. 부르는 쪽은 공식 API 의 예외 대신 이것으로 갈린다.
 */
sealed interface ClubSyncResult {
    /** 반영했다 */
    data object Synced : ClubSyncResult

    /** 공식 API 에 클럽이 없다(404). 클럽을 삭제로 표시했다 */
    data object NotFound : ClubSyncResult

    /** 공식 API 가 점검 중이다(503). 점검을 자동으로 등록했다 */
    data object UnderMaintenance : ClubSyncResult
}
