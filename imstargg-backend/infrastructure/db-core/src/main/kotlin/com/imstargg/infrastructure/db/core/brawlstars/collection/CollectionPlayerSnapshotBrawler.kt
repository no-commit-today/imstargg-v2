package com.imstargg.infrastructure.db.core.brawlstars.collection

import com.fasterxml.jackson.annotation.JsonIgnoreProperties

@JsonIgnoreProperties(ignoreUnknown = true)
data class CollectionPlayerSnapshotBrawler(
    val brawlerBrawlStarsId: Long,
    val power: Int,
    val rank: Int,
    val trophies: Int,
    val highestTrophies: Int,
    val prestigeLevel: Int = 0,
    val currentWinStreak: Int = 0,
    val maxWinStreak: Int = 0,
    val skinBrawlStarsId: Long? = null,
    val buffyHyperCharge: Boolean = false,
    val buffyGadget: Boolean = false,
    val buffyStarPower: Boolean = false,
    val gadgetBrawlStarsIds: List<Long> = emptyList(),
    val starPowerBrawlStarsIds: List<Long> = emptyList(),
    val hyperChargeBrawlStarsIds: List<Long> = emptyList(),
    val gears: List<CollectionPlayerSnapshotGear> = emptyList(),
)
