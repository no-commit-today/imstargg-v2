package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId

data class BrawlerItemOwnershipRate(
    val itemId: BrawlStarsId,
    val ownerCount: Long,
    val totalCount: Long,
) {
    val ownershipRate: Double get() = if (totalCount > 0) ownerCount.toDouble() / totalCount else 0.0
}
