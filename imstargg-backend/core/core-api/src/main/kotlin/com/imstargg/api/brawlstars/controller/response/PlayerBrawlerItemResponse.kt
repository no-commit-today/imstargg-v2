package com.imstargg.api.brawlstars.controller.response

data class PlayerBrawlerItemResponse<T>(
    val item: T,
    val owned: Boolean,
)
