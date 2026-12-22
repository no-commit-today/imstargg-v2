package com.imstargg.batch.statistics.domain.percentile

import java.util.SortedMap
import java.util.TreeMap

/**
 * 한 지표의 분포. 값마다 그 값인 계정 수를 센 것이다(구간 폭 1). 가중한 분포의 계정 수는 추정한 풀의 계정 수다.
 *
 * @property countsByValue 값 → 그 값인 계정 수. 계정이 없는 값은 키가 없다.
 * @property sampleCount 표본의 계정 수. 그대로 센 분포에서는 분모와 같다.
 */
class PlayerPercentileDistribution(
    val countsByValue: SortedMap<Int, Long>,
    val sampleCount: Long = countsByValue.values.sum(),
) {
    /** 분포에 든 계정 수. */
    val denominator: Long = countsByValue.values.sum()

    /** 값이 [value] 와 같거나 높은 계정 수. */
    fun atOrAboveCount(value: Int): Long = countsByValue.tailMap(value).values.sum()

    /**
     * 위에서부터 센 계정 수가 분모의 [percent]% 에 처음 닿는 값(요약 로그의 분위수). 분모가 0 이면 null 이다.
     *
     * 같거나 높은 계정이 [percent]% 이상인 값 가운데 가장 높은 값이다. 중앙값은 50, 상위 10% 는 10 이다.
     */
    fun valueAtTopPercent(percent: Double): Int? {
        if (denominator == 0L) return null
        var atOrAbove = denominator
        var found: Int? = null
        for ((value, count) in countsByValue) {
            // 나눗셈 없이 견준다. 같거나 높은 수 ÷ 분모 ≥ percent ÷ 100
            if (atOrAbove * 100.0 < percent * denominator) break
            found = value
            atOrAbove -= count
        }
        return found
    }

    companion object {
        /**
         * 가중한 수를 정수로 바꾼 분포. 높은 값부터 누적한 합을 반올림하고, 바로 위 값까지의 반올림 합을 뺀 것이 그 값의 계정 수다
         * (`docs/superpowers/specs/2026-12-22-player-percentile-registration-weight-design.md` 4.3).
         * 같거나 높은 계정 수가 어느 값에서도 반 명 넘게 어긋나지 않는다. 값마다 반올림하면 오차가 쌓인다.
         *
         * @param weightedCounts 인덱스가 값인 가중한 계정 수. 계정이 없는 값은 0.0 이다.
         */
        fun ofWeighted(
            weightedCounts: DoubleArray,
            sampleCount: Long,
        ): PlayerPercentileDistribution {
            val countsByValue = TreeMap<Int, Long>()
            var weightedSum = 0.0
            var roundedSum = 0L
            for (value in weightedCounts.indices.reversed()) {
                val weightedCount = weightedCounts[value]
                if (weightedCount == 0.0) continue
                weightedSum += weightedCount
                val rounded = Math.round(weightedSum)
                countsByValue[value] = rounded - roundedSum
                roundedSum = rounded
            }
            return PlayerPercentileDistribution(countsByValue = countsByValue, sampleCount = sampleCount)
        }
    }
}
