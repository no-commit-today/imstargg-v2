package com.imstargg.core.domain.statistics

import com.imstargg.core.domain.brawlstars.BrawlStarsId

/**
 * 패치 하나에서 브롤러 X 기준 3인 줄 하나의 승·패·무. X 가 두 짝과 한 팀이었던 전투다.
 * 짝 둘은 순서가 없고, 저장 순서대로 `pairBrawler1Id < pairBrawler2Id` 다.
 */
data class BrawlerTrioResultCount(
    val brawlerId: BrawlStarsId,
    val pairBrawler1Id: BrawlStarsId,
    val pairBrawler2Id: BrawlStarsId,
    val resultCount: ResultCount,
)
