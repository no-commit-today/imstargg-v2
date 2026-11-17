package com.imstargg.core.batch.domain.statistics

import com.imstargg.core.enums.StatsTierRange

/**
 * 2인 조합 집계 키. 브롤러(X) 기준이라 방향이 있다. `(X, 짝)` 과 `(짝, X)` 는 다른 키다.
 * 티어 구간은 X 본인 trophies 로 정한 값이다.
 */
data class BrawlerPairBattleStatsKey(
    val brawlerBrawlStarsId: Long,
    val pairBrawlerBrawlStarsId: Long,
    val tierRange: StatsTierRange,
)
