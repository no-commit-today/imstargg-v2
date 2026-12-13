package com.imstargg.worker.brawlstars.domain.collection

import java.util.concurrent.atomic.AtomicLong
import kotlin.math.ceil

/**
 * 고른 ID 가운데 조건에 맞은 몫의 추정. 스레드에 안전하다. 요약 로그의 셈과 따로다(셈은 5분마다 0 이 된다).
 *
 * 지수 평활([SMOOTHING])로 따라가고 [[MIN_VALUE], [MAX_VALUE]] 안에 둔다.
 */
class CollectionPlayerCandidateRate(
    initial: Double = 0.85,
) {
    init {
        require(initial in MIN_VALUE..MAX_VALUE) { "initial=$initial 가 [$MIN_VALUE, $MAX_VALUE] 밖이다" }
    }

    // 읽고 쓰는 사이에 다른 기록이 끼어도 값이 깨지지 않게 실수의 비트를 원자적으로 고친다
    private val bits = AtomicLong(initial.toRawBits())

    val value: Double
        get() = Double.fromBits(bits.get())

    /** [idCount] 개를 골라 [targetCount] 개가 맞았음을 적는다. [idCount] 가 0 이면 아무것도 하지 않는다. */
    fun record(
        idCount: Int,
        targetCount: Int,
    ) {
        if (idCount == 0) return
        val observed = targetCount.toDouble() / idCount
        bits.updateAndGet { current ->
            (Double.fromBits(current) * (1 - SMOOTHING) + observed * SMOOTHING)
                .coerceIn(MIN_VALUE, MAX_VALUE)
                .toRawBits()
        }
    }

    /** [neededCount] 명을 [margin] 배의 여유로 채우려면 고를 ID 의 수. [[neededCount], [cap]] 으로 자른다. */
    fun idCountFor(
        neededCount: Int,
        margin: Double,
        cap: Int,
    ): Int {
        if (neededCount <= 0) return 0
        return ceil(neededCount / value * margin).toInt().coerceAtMost(cap).coerceAtLeast(neededCount)
    }

    companion object {
        const val MIN_VALUE = 0.05
        const val MAX_VALUE = 1.0
        private const val SMOOTHING = 0.05
    }
}
