package com.imstargg.batch.statistics.domain.patch

import com.imstargg.core.enums.StatsTierRange

/** 1인 통계(승률·순위)와 밴 통계의 집계 키. 날짜가 없다. 밴 통계에서 [brawlerBrawlStarsId] 는 밴된 브롤러다. */
data class BrawlerEventBattleStatsKey(
    val tierRange: StatsTierRange,
    val eventBrawlStarsId: Long,
    val brawlerBrawlStarsId: Long,
)
