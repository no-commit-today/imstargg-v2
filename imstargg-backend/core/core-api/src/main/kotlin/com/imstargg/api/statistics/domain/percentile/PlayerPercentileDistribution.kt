package com.imstargg.api.statistics.domain.percentile

import com.imstargg.core.enums.PlayerPercentile
import java.math.BigDecimal

/**
 * 한 지표 · 한 브롤러의 분포. 넘겨받은 Map 은 들고 있지 않고,
 * 오름차순 값과 "그 값부터 끝까지의 계정 수 합"만 기본형 배열로 둔다.
 */
class PlayerPercentileDistribution(
    private val denominator: Long,
    private val sampleCount: Long, // 가중 전, 이 분포에 든 표본의 계정 수
    counts: Map<Int, Long>, // 값 → 그 값인 계정 수
) {
    private val values: IntArray = counts.keys.toIntArray().apply { sort() }

    // atOrAboveCounts[i] = values[i] 부터 끝까지의 계정 수 합. 마지막 칸(values.size)은 0.
    private val atOrAboveCounts: LongArray =
        LongArray(values.size + 1).also { sums ->
            for (i in values.indices.reversed()) {
                sums[i] = sums[i + 1] + counts.getValue(values[i])
            }
        }

    /** 값이 같거나 높은 계정 수 ÷ 분모의 표기 값. 표본의 계정 수가 하한 미만이면 null. */
    fun percentileOf(value: Int): BigDecimal? {
        val atOrAboveCount = atOrAboveCounts[firstIndexAtOrAbove(value)]
        return PlayerPercentile.of(atOrAboveCount = atOrAboveCount, denominator = denominator, sampleCount = sampleCount)
    }

    private fun firstIndexAtOrAbove(value: Int): Int {
        var low = 0
        var high = values.size
        while (low < high) {
            val mid = (low + high) ushr 1
            if (values[mid] < value) low = mid + 1 else high = mid
        }
        return low
    }
}
