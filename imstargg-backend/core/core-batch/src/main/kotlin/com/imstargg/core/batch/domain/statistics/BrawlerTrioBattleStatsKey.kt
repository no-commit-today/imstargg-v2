package com.imstargg.core.batch.domain.statistics

import com.imstargg.core.enums.StatsTierRange

/**
 * 3인 조합 집계 키. 브롤러(X) 기준이고, 짝 둘은 순서가 없으므로 `pairBrawler1BrawlStarsId < pairBrawler2BrawlStarsId` 로 정렬해 담는다.
 * 티어 구간은 X 본인 trophies 로 정한 값이다.
 */
data class BrawlerTrioBattleStatsKey(
    val brawlerBrawlStarsId: Long,
    val pairBrawler1BrawlStarsId: Long,
    val pairBrawler2BrawlStarsId: Long,
    val tierRange: StatsTierRange,
)
