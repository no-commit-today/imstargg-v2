package com.imstargg.api.brawlstars.domain.ranking

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.BrawlStarsTag

data class RankingPlayer(
    val tag: BrawlStarsTag,
    val name: String,
    val nameColor: String?,
    val iconId: BrawlStarsId,
    val iconImageUrl: String?,
    val clubName: String,
)
