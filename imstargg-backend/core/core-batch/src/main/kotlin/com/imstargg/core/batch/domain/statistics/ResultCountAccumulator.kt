package com.imstargg.core.batch.domain.statistics

import com.imstargg.core.enums.BattleResult
import com.imstargg.infrastructure.db.core.statistics.ResultCountEmbedded

class ResultCountAccumulator<K> {
    private val counts = mutableMapOf<K, ResultCount>()

    fun add(
        key: K,
        result: BattleResult,
    ) {
        counts.getOrPut(key) { ResultCount() }.add(result)
    }

    /** 키마다 transform 한 값. 훑을 때 하나씩 만들어 준다. */
    fun <R> map(transform: (K, ResultCountEmbedded) -> R): Sequence<R> =
        counts.asSequence().map { (key, count) -> transform(key, count.toEmbedded()) }

    fun forEach(consumer: (K, ResultCountEmbedded) -> Unit) {
        counts.forEach { (key, count) ->
            consumer(key, count.toEmbedded())
        }
    }

    private class ResultCount {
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

        fun toEmbedded(): ResultCountEmbedded =
            ResultCountEmbedded.create(
                victoryCount = victoryCount,
                defeatCount = defeatCount,
                drawCount = drawCount,
            )
    }
}
