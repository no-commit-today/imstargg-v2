package com.imstargg.worker.brawlstars.domain.collection

import com.imstargg.core.enums.BattleEventModeResultType

/**
 * 수집 필터의 수. 통과한 전투(대상)는 결과 유형별로, 거른 전투는 결과 유형과 이유별로 센다.
 * 대상 수는 이미 있거나 같은 키인 전투를 빼기 전의 수다.
 *
 * 결과 유형은 수집 모드 목록에서 찾은 모드의 유형이고, 모드 ID 가 없거나 목록에 없으면 모름(null)이다.
 */
data class CollectionBattleFilterCounts(
    val targetRankBattles: Long = 0,
    val targetResultBattles: Long = 0,
    val filteredBattles: Map<Filtered, Long> = emptyMap(),
) {
    /** 거른 전투의 칸 하나. [resultType] 이 null 이면 결과 유형을 모른다. */
    data class Filtered(
        val resultType: BattleEventModeResultType?,
        val reason: CollectionBattleFilterReason,
    )

    val isEmpty: Boolean
        get() = targetRankBattles == 0L && targetResultBattles == 0L && filteredBattles.values.all { it == 0L }

    fun filteredBattleCount(
        resultType: BattleEventModeResultType?,
        reason: CollectionBattleFilterReason,
    ): Long = filteredBattles[Filtered(resultType, reason)] ?: 0L

    operator fun plus(other: CollectionBattleFilterCounts): CollectionBattleFilterCounts =
        CollectionBattleFilterCounts(
            targetRankBattles = targetRankBattles + other.targetRankBattles,
            targetResultBattles = targetResultBattles + other.targetResultBattles,
            filteredBattles =
                (filteredBattles.keys + other.filteredBattles.keys).associateWith { key ->
                    (filteredBattles[key] ?: 0L) + (other.filteredBattles[key] ?: 0L)
                },
        )

    companion object {
        val EMPTY = CollectionBattleFilterCounts()
    }
}
