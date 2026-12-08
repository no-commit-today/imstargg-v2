package com.imstargg.api.brawlstars.domain.player

data class PlayerBrawlerItem<T>(
    val item: T,
    val owned: Boolean,
)
