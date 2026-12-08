package com.imstargg.admin.brawlstars.controller.response

import com.imstargg.admin.brawlstars.application.Brawler
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.Language

data class BrawlerResponse(
    val brawlStarsId: Long,
    val names: Map<Language, String>,
    val rarity: BrawlerRarity,
    val role: BrawlerRole,
    val imageUrl: String?,
) {
    companion object {
        fun from(brawler: Brawler): BrawlerResponse =
            BrawlerResponse(
                brawlStarsId = brawler.brawlStarsId,
                names = brawler.names,
                rarity = brawler.rarity,
                role = brawler.role,
                imageUrl = brawler.imageUrl,
            )
    }
}
