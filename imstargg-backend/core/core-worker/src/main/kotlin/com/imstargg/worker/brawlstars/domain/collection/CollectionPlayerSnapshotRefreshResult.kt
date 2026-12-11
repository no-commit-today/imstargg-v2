package com.imstargg.worker.brawlstars.domain.collection

/**
 * 후보 하나의 스냅샷을 새로 받은 결과.
 */
sealed interface CollectionPlayerSnapshotRefreshResult {
    /** 프로필을 받아 줄을 썼다 */
    data class Fetched(
        val write: CollectionPlayerSnapshotWrite,
    ) : CollectionPlayerSnapshotRefreshResult

    /** 공식 API 에 없는 태그라 결과만 적었다 */
    data class NotFound(
        val write: CollectionPlayerSnapshotWrite,
    ) : CollectionPlayerSnapshotRefreshResult

    /** 공식 API 가 점검 중이라 쓰지 않았다 */
    data object UnderMaintenance : CollectionPlayerSnapshotRefreshResult

    /** 받기나 쓰기가 실패했다. [writeFailed] 가 true 면 받은 뒤 쓰다 실패한 것이다 */
    data class Failed(
        val writeFailed: Boolean,
    ) : CollectionPlayerSnapshotRefreshResult
}
