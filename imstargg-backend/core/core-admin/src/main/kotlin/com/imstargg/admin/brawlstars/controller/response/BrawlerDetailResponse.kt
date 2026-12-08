package com.imstargg.admin.brawlstars.controller.response

import com.imstargg.admin.brawlstars.application.BrawlerDetail
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.Language

data class BrawlerDetailResponse(
    val brawlStarsId: Long,
    val names: Map<Language, String>,
    val rarity: BrawlerRarity,
    val role: BrawlerRole,
    val imageUrl: String?,
    val buffies: List<BuffyResponse>,
    val starPowers: List<StarPowerResponse>,
    val gadgets: List<GadgetResponse>,
    val hyperCharges: List<HyperChargeResponse>,
    val linkedGearBrawlStarsIds: Set<Long>,
    val allGears: List<GearResponse>,
) {
    companion object {
        fun from(detail: BrawlerDetail): BrawlerDetailResponse =
            BrawlerDetailResponse(
                brawlStarsId = detail.brawlStarsId,
                names = detail.names,
                rarity = detail.rarity,
                role = detail.role,
                imageUrl = detail.imageUrl,
                buffies = detail.buffies.map { BuffyResponse(type = it.type, imageUrl = it.imageUrl) },
                starPowers =
                    detail.starPowers.map {
                        StarPowerResponse(brawlStarsId = it.brawlStarsId, names = it.names, imageUrl = it.imageUrl)
                    },
                gadgets =
                    detail.gadgets.map {
                        GadgetResponse(brawlStarsId = it.brawlStarsId, names = it.names, imageUrl = it.imageUrl)
                    },
                hyperCharges =
                    detail.hyperCharges.map {
                        HyperChargeResponse(brawlStarsId = it.brawlStarsId, names = it.names, imageUrl = it.imageUrl)
                    },
                linkedGearBrawlStarsIds = detail.linkedGearBrawlStarsIds,
                allGears = detail.allGears.map(GearResponse::from),
            )
    }
}
