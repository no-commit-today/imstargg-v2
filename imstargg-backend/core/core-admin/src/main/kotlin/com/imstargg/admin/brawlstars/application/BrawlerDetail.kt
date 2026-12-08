package com.imstargg.admin.brawlstars.application

import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.BuffyType
import com.imstargg.core.enums.Language

data class BrawlerDetail(
    val brawlStarsId: Long,
    val names: Map<Language, String>,
    val rarity: BrawlerRarity,
    val role: BrawlerRole,
    val imageUrl: String?,
    val buffies: List<Buffy>,
    val starPowers: List<StarPower>,
    val gadgets: List<Gadget>,
    val hyperCharges: List<HyperCharge>,
    val linkedGearBrawlStarsIds: Set<Long>,
    val allGears: List<Gear>,
) {
    data class Buffy(
        val type: BuffyType,
        val imageUrl: String?,
    )

    data class StarPower(
        val brawlStarsId: Long,
        val names: Map<Language, String>,
        val imageUrl: String?,
    )

    data class Gadget(
        val brawlStarsId: Long,
        val names: Map<Language, String>,
        val imageUrl: String?,
    )

    data class HyperCharge(
        val brawlStarsId: Long,
        val names: Map<Language, String>,
        val imageUrl: String?,
    )
}
