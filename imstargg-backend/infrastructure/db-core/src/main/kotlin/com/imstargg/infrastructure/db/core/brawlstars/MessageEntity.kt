package com.imstargg.infrastructure.db.core.brawlstars

import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.Table

/**
 * 빈 내용은 저장하지 않는다. 화면은 언어 하나가 비면 다음 언어로 넘어가는데,
 * 빈 문자열이 저장돼 있으면 그 자리에서 멈춰 이름이 빈칸으로 나간다.
 * 번역이 없다는 사실은 행이 없는 것으로만 나타낸다.
 */
@Entity
@Table(
    name = "message",
    indexes = [
        Index(name = "uk_message__type_brawlstarsid_lang", columnList = "type, brawlstars_id, lang", unique = true),
    ],
)
class MessageEntity(
    @Enumerated(EnumType.STRING)
    @Column(name = "type", length = 45, updatable = false, nullable = false)
    val type: MessageType,
    @Column(name = "brawlstars_id", updatable = false, nullable = false)
    val brawlStarsId: Long,
    @Enumerated(EnumType.STRING)
    @Column(name = "lang", length = 25, updatable = false, nullable = false)
    val lang: Language,
    @Column(name = "content", updatable = false, nullable = false)
    val content: String,
) : BaseTimeEntity() {
    init {
        require(content.isNotBlank()) { "message content must not be blank: type=$type, brawlStarsId=$brawlStarsId, lang=$lang" }
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "message_id")
    val id: Long? = null
}
