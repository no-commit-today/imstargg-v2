package com.imstargg.api.brawlstars.domain.ranking

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.core.enums.Country

data class BrawlerRanking(
    val country: Country,
    val brawlerId: BrawlStarsId,
    val rank: Int,
    val player: RankingPlayer,
    val trophies: Int,
    val rankChange: Int?,
)
