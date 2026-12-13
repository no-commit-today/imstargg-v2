package com.imstargg.batch.statistics.domain.percentile

/**
 * 시즌 나이로 정하는 경쟁전 창의 길이(`docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.6).
 *
 * 창은 다시 셀 때 정해 세대에 적는다. API 는 창을 계산하지 않으므로 core-enum 이 아닌 배치의 도메인에 둔다.
 */
object RankedPercentileWindow {
    /**
     * 시즌 나이(시간)를 [divisor] 로 나눠 올림한 시간. 1시간보다 짧지 않고 [capHours] 보다 길지 않다.
     *
     * @param seasonAgeHours 시간 단위로 올린 시즌 나이. null(처음 보인 때를 모름)이면 [capHours] 다.
     */
    fun hours(
        seasonAgeHours: Long?,
        divisor: Int,
        capHours: Int,
    ): Int {
        if (seasonAgeHours == null) return capHours
        return Math.ceilDiv(seasonAgeHours, divisor.toLong()).coerceIn(1L, capHours.toLong()).toInt()
    }
}
