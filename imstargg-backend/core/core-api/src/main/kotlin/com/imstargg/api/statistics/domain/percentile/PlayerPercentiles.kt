package com.imstargg.api.statistics.domain.percentile

import java.math.BigDecimal

/**
 * 한 플레이어의 상위 N% 값. 값이 없으면 null, 브롤러는 값이 있는 것만 싣는다.
 */
data class PlayerPercentiles(
    val trophy: BigDecimal?,
    val ranked: BigDecimal?,
    val brawlerTrophies: Map<Long, BigDecimal>, // 값이 있는 브롤러만
) {
    companion object {
        val EMPTY = PlayerPercentiles(trophy = null, ranked = null, brawlerTrophies = emptyMap())
    }
}
