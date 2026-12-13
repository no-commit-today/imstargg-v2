package com.imstargg.worker.brawlstars.domain.collection

/**
 * 한 번의 battlelog 호출에서 만든 전체 수집 전투들. [unbuildableCount] 는 만들 수 없어 건너뛴 전투의 수다.
 */
data class CollectionFullBattleLog(
    val battles: List<CollectionFullBattle>,
    val unbuildableCount: Int,
)
