package com.imstargg.api.brawlstars.domain.brawler

data class BrawlerItems(
    val gadgets: List<Gadget>,
    val gears: List<Gear>,
    val starPowers: List<StarPower>,
    val hyperCharge: HyperCharge?,
    val buffies: Buffies?,
)
