package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.worker.brawlstars.domain.Battle

/**
 * 수집 필터를 통과한 전투. 저장에 쓰는 값을 non-null 로 들고, 유형의 결과형·순위형에 따라 갈린다.
 * `CollectionBattleAggregateApplier` 의 수집 필터만 만든다.
 */
internal sealed class CollectionTargetBattle(
    val battle: Battle,
    val eventBrawlStarsId: Long,
    val eventModeBrawlStarsId: Long,
    val eventMap: String,
    val mode: String,
    val type: String,
) {
    class Rank(
        battle: Battle,
        eventBrawlStarsId: Long,
        eventModeBrawlStarsId: Long,
        eventMap: String,
        mode: String,
        type: String,
        val battleRank: Int,
    ) : CollectionTargetBattle(
            battle = battle,
            eventBrawlStarsId = eventBrawlStarsId,
            eventModeBrawlStarsId = eventModeBrawlStarsId,
            eventMap = eventMap,
            mode = mode,
            type = type,
        )

    class Result(
        battle: Battle,
        eventBrawlStarsId: Long,
        eventModeBrawlStarsId: Long,
        eventMap: String,
        mode: String,
        type: String,
        val result: String,
    ) : CollectionTargetBattle(
            battle = battle,
            eventBrawlStarsId = eventBrawlStarsId,
            eventModeBrawlStarsId = eventModeBrawlStarsId,
            eventMap = eventMap,
            mode = mode,
            type = type,
        )
}
