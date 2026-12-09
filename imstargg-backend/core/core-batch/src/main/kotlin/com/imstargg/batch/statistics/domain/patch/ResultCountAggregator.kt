package com.imstargg.batch.statistics.domain.patch

import com.imstargg.batch.statistics.domain.BattleResultCount
import com.imstargg.core.enums.BattleResult

class ResultCountAggregator<K> {
    private val counts = mutableMapOf<K, MutableResultCount>()

    fun add(
        key: K,
        result: BattleResult,
    ) {
        counts.getOrPut(key) { MutableResultCount() }.add(result)
    }

    /** 키마다 transform 한 값. 훑을 때 하나씩 만들어 준다. */
    fun <R> map(transform: (K, BattleResultCount) -> R): Sequence<R> =
        counts.asSequence().map { (key, count) -> transform(key, count.toBattleResultCount()) }

    private class MutableResultCount {
        var victoryCount: Long = 0
        var defeatCount: Long = 0
        var drawCount: Long = 0

        fun add(result: BattleResult) {
            when (result) {
                BattleResult.VICTORY -> victoryCount++
                BattleResult.DEFEAT -> defeatCount++
                BattleResult.DRAW -> drawCount++
            }
        }

        fun toBattleResultCount(): BattleResultCount =
            BattleResultCount(
                victoryCount = victoryCount,
                defeatCount = defeatCount,
                drawCount = drawCount,
            )
    }
}
