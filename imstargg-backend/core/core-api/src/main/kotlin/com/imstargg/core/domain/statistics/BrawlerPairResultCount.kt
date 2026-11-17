package com.imstargg.core.domain.statistics

import com.imstargg.core.domain.brawlstars.BrawlStarsId

/**
 * 패치 하나에서 브롤러 X 기준 2인 줄 하나의 승·패·무. X 가 [pairBrawlerId] 와 한 팀이었던 전투다.
 * 같은 조합의 반대 방향 줄(짝 기준)은 따로 있고 값이 다를 수 있다.
 */
data class BrawlerPairResultCount(
    val brawlerId: BrawlStarsId,
    val pairBrawlerId: BrawlStarsId,
    val resultCount: ResultCount,
)
