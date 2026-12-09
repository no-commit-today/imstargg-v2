package com.imstargg.api.brawlstars.implement

import com.imstargg.api.brawlstars.domain.Message
import com.imstargg.api.brawlstars.domain.Messages
import com.imstargg.infrastructure.db.core.brawlstars.MessageEntity

internal fun toMessages(entities: List<MessageEntity>?): Messages {
    if (entities.isNullOrEmpty()) return Messages(emptyMap())
    return Messages.create(entities.map { Message(it.lang, it.content) })
}
