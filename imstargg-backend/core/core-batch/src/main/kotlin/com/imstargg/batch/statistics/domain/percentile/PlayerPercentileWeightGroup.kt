package com.imstargg.batch.statistics.domain.percentile

/**
 * 가중치 하나를 함께 쓰는 층의 묶음. 표본이 넉넉한 층은 혼자 한 묶음이다.
 *
 * @property strata 묶음에 든 층. 풀에 줄이 없는 층이 사이에 낄 수 있다.
 * @property poolCount 묶음에 든 풀의 줄 수.
 * @property sampleCount 묶음에 든 창 안의 표본 줄 수.
 */
data class PlayerPercentileWeightGroup(
    val strata: IntRange,
    val poolCount: Long,
    val sampleCount: Long,
) {
    /** 표본 한 줄이 대표하는 풀의 줄 수. */
    val weight: Double
        get() = poolCount.toDouble() / sampleCount
}
