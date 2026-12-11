package com.imstargg.worker.brawlstars.domain.collection

object CollectionPlayerSnapshotCandidates {
    private val order =
        compareBy<CollectionPlayerSnapshotCandidate> { it.receivedAt != null }
            .thenBy { it.receivedAt }

    /**
     * 스냅샷이 없는 것을 먼저, 그다음 받은 시각이 이른 것부터 [count] 개.
     *
     * 같으면 들어온 차례를 따른다(안정 정렬). 후보는 섞인 차례로 들어오므로 동률은 무작위로 풀린다 — ID 로 풀면 배포 직후
     * 모두가 "아직 받지 않음"으로 같아 작은 ID 부터 받게 되어, 무작위 추첨이 ID 차례의 순회가 된다.
     */
    fun pick(
        candidates: List<CollectionPlayerSnapshotCandidate>,
        count: Int,
    ): List<CollectionPlayerSnapshotCandidate> = candidates.sortedWith(order).take(count)
}
