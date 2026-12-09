package com.imstargg.api.statistics.controller.response

import com.imstargg.api.statistics.domain.BrawlerBuffyOwnershipRate
import com.imstargg.api.statistics.domain.BrawlerItemOwnershipRate

data class BrawlerItemOwnershipStatsItemResponse(
    val itemId: Long,
    val ownershipRate: Double,
    val ownerCount: Long,
    val totalCount: Long,
) {
    companion object {
        fun of(rate: BrawlerItemOwnershipRate) =
            BrawlerItemOwnershipStatsItemResponse(
                itemId = rate.itemId.value,
                ownershipRate = rate.ownershipRate,
                ownerCount = rate.ownerCount,
                totalCount = rate.totalCount,
            )
    }
}

data class BrawlerBuffyOwnershipStatsItemResponse(
    val buffyType: String,
    val ownershipRate: Double,
    val ownerCount: Long,
    val totalCount: Long,
) {
    companion object {
        fun of(rate: BrawlerBuffyOwnershipRate) =
            BrawlerBuffyOwnershipStatsItemResponse(
                buffyType = rate.buffyType.name,
                ownershipRate = rate.ownershipRate,
                ownerCount = rate.ownerCount,
                totalCount = rate.totalCount,
            )
    }
}

data class BrawlerItemOwnershipStatsResponse(
    val gears: List<BrawlerItemOwnershipStatsItemResponse>,
    val gadgets: List<BrawlerItemOwnershipStatsItemResponse>,
    val starPowers: List<BrawlerItemOwnershipStatsItemResponse>,
    val hyperCharges: List<BrawlerItemOwnershipStatsItemResponse>,
    val buffies: List<BrawlerBuffyOwnershipStatsItemResponse>,
)
