package com.imstargg.admin.brawlstars.controller.request

import com.imstargg.core.enums.Language

data class BrawlerSubItemRegisterRequest(
    val brawlStarsId: Long,
    val messages: Map<Language, String> = emptyMap(),
)
