package com.imstargg.core.enums

import java.math.BigDecimal
import java.math.RoundingMode

/**
 * 상위 N% 백분위 계산. Double 로 셈하지 않는다(경계가 뒤집힌다).
 */
object PlayerPercentile {
    /** 백분위를 내는 표본의 계정 수 하한. */
    const val MIN_DENOMINATOR: Long = 1_000

    private val HUNDRED = BigDecimal(100)
    private val MIN_VALUE = BigDecimal("0.01")

    /** 표기 값. 반올림 · 소수 둘째 자리 · 최소 0.01. 비율은 분모로 내고, 표본의 계정 수가 하한 미만이면 null. */
    fun of(
        atOrAboveCount: Long,
        denominator: Long,
        sampleCount: Long,
    ): BigDecimal? {
        if (sampleCount < MIN_DENOMINATOR) return null
        val value =
            BigDecimal(atOrAboveCount)
                .multiply(HUNDRED)
                .divide(BigDecimal(denominator), 2, RoundingMode.HALF_UP)
        return if (value < MIN_VALUE) MIN_VALUE else value
    }

    /** 반올림 전 값(요약 로그용). 소수 넷째 자리 아래는 버린다. 분모가 0 이면 null. */
    fun rawOf(
        atOrAboveCount: Long,
        denominator: Long,
    ): BigDecimal? {
        if (denominator == 0L) return null
        return BigDecimal(atOrAboveCount)
            .multiply(HUNDRED)
            .divide(BigDecimal(denominator), 4, RoundingMode.DOWN)
    }
}
