package com.imstargg.api.brawlstars.domain

import com.imstargg.core.enums.Language

data class Message(
    val language: Language,
    val content: String,
)
