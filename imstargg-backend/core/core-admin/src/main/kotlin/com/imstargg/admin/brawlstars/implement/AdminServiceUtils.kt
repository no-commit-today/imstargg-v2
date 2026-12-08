package com.imstargg.admin.brawlstars.implement

import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.brawlstars.MessageEntity

fun toMessages(entities: List<MessageEntity>?): Map<Language, String> {
    if (entities.isNullOrEmpty()) return emptyMap()
    return entities.associate { it.lang to it.content }
}
