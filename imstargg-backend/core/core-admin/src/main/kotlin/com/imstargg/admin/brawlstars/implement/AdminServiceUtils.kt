package com.imstargg.admin.brawlstars.implement

import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.brawlstars.MessageEntity
import com.imstargg.infrastructure.db.core.brawlstars.MessageType
import com.imstargg.infrastructure.db.core.brawlstars.repository.MessageJpaRepository

fun toMessages(entities: List<MessageEntity>?): Map<Language, String> {
    if (entities.isNullOrEmpty()) return emptyMap()
    return entities.associate { it.lang to it.content }
}

/**
 * 한 대상의 언어별 이름을 통째로 바꾼다. 빈 이름은 저장하지 않는다.
 * 지운 뒤 flush 하고 새로 저장해 (유형, ID, 언어) 유니크 인덱스에 걸리지 않는다.
 * 트랜잭션을 열지 않으므로 대상 등록과 한 트랜잭션으로 묶으려면 호출부의 트랜잭션 안에서 부른다.
 */
fun MessageJpaRepository.updateMessages(
    type: MessageType,
    brawlStarsId: Long,
    messages: Map<Language, String>,
) {
    deleteAllByTypeAndBrawlStarsId(type, brawlStarsId)
    flush()
    messages.filter { it.value.isNotBlank() }.forEach { (lang, content) ->
        save(MessageEntity(type = type, brawlStarsId = brawlStarsId, lang = lang, content = content))
    }
}
