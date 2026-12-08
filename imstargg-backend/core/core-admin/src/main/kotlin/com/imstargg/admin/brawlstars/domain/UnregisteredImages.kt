package com.imstargg.admin.brawlstars.domain

data class UnregisteredImages(
    val targetCount: Int,
    val registeredCount: Int,
    val unregisteredBrawlStarsIds: List<Long>,
)
