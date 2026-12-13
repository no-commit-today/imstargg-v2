package com.imstargg.batch.statistics.domain.percentile

import java.util.SortedMap

/**
 * 한 지표의 분포. 값마다 그 값인 계정 수를 센 것이다(구간 폭 1).
 *
 * @property countsByValue 값 → 그 값인 계정 수. 계정이 없는 값은 키가 없다.
 */
class PlayerPercentileDistribution(
    val countsByValue: SortedMap<Int, Long>,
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
}
