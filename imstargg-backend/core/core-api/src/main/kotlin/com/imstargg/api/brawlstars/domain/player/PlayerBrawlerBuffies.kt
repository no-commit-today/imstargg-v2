package com.imstargg.api.brawlstars.domain.player

import com.imstargg.api.brawlstars.domain.brawler.Buffy

data class PlayerBrawlerBuffies(
    val gadget: PlayerBrawlerItem<Buffy>,
    val starPower: PlayerBrawlerItem<Buffy>,
    val hyperCharge: PlayerBrawlerItem<Buffy>,
)
