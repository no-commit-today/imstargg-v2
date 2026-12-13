package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId

/** 밴 통계 줄 하나(이벤트 × 밴된 브롤러). 범위의 줄을 거르지 않고 모두 넘긴다. */
data class BrawlerBanCount(
    val brawlerId: BrawlStarsId,
    val battleCount: Long,
    val totalCount: Long,
)
