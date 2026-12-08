package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.brawler.Gear
import com.imstargg.core.enums.GearRarity

data class GearResponse(
    val id: Long,
    val rarity: GearRarity,
    val name: MessagesResponse,
    val imageUrl: String?,
) {
    companion object {
        fun of(gear: Gear) =
            GearResponse(
                id = gear.id.value,
                rarity = gear.rarity,
                name = MessagesResponse.of(gear.name),
                imageUrl = gear.imageUrl,
            )
    }
}
