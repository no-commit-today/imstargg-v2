package com.imstargg.api.brawlstars.domain.player

import com.imstargg.api.brawlstars.domain.brawler.Brawler
import com.imstargg.api.brawlstars.domain.brawler.Gadget
import com.imstargg.api.brawlstars.domain.brawler.Gear
import com.imstargg.api.brawlstars.domain.brawler.HyperCharge
import com.imstargg.api.brawlstars.domain.brawler.StarPower

data class PlayerBrawler(
    val brawler: Brawler?,
    val power: Int,
    val rank: Int,
    val trophies: Int,
    val highestTrophies: Int,
    val prestigeLevel: Int,
    val gadgets: List<PlayerBrawlerItem<Gadget>>,
    val gears: List<PlayerBrawlerItem<Gear>>,
    val starPowers: List<PlayerBrawlerItem<StarPower>>,
    val hyperCharge: PlayerBrawlerItem<HyperCharge>?,
    val buffies: PlayerBrawlerBuffies?,
)
