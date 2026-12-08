package com.imstargg.admin.brawlstars.controller.response

import com.imstargg.admin.brawlstars.application.Gear
import com.imstargg.core.enums.GearRarity
import com.imstargg.core.enums.Language

data class GearResponse(
    val brawlStarsId: Long,
    val names: Map<Language, String>,
    val rarity: GearRarity,
    val imageUrl: String?,
) {
    companion object {
        fun from(gear: Gear): GearResponse =
            GearResponse(
                brawlStarsId = gear.brawlStarsId,
                names = gear.names,
                rarity = gear.rarity,
                imageUrl = gear.imageUrl,
            )
    }
}
