package com.imstargg.api.brawlstars.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.Message
import com.imstargg.api.brawlstars.domain.Messages
import com.imstargg.api.brawlstars.domain.event.BattleEvent
import com.imstargg.api.brawlstars.domain.event.BattleEventMode
import com.imstargg.api.brawlstars.implement.CloudFrontProperties
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.MessageEntity
import com.imstargg.infrastructure.db.core.brawlstars.MessageType
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.MessageJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
@Transactional(readOnly = true)
class BattleEventRepository(
    private val battleEventJpaRepository: BattleEventJpaRepository,
    private val messageJpaRepository: MessageJpaRepository,
    private val brawlStarsImageJpaRepository: BrawlStarsImageJpaRepository,
    private val cloudFrontProperties: CloudFrontProperties,
) {
    /**
     * 전체 이벤트를 메시지·아이콘과 함께 벌크 조립한다 (요청당 상수 쿼리).
     *
     * LAZY `mode` 프록시는 접근 시 초기화되지만 `default_batch_fetch_size`(300) 배치 페치로
     * 이벤트 수와 무관하게 상수 회수의 IN 쿼리로 묶인다.
     */
    fun findAll(): List<BattleEvent> = toBattleEvents(battleEventJpaRepository.findAll())

    fun findAll(ids: Collection<Long>): List<BattleEvent> = toBattleEvents(battleEventJpaRepository.findAllByBrawlStarsIdIn(ids))

    fun find(id: BrawlStarsId): BattleEvent? = findAll(listOf(id.value)).singleOrNull()

    private fun toBattleEvents(eventEntities: List<BattleEventEntity>): List<BattleEvent> {
        if (eventEntities.isEmpty()) return emptyList()

        val eventIds = eventEntities.map { it.brawlStarsId }
        val modeIds = eventEntities.mapNotNull { it.mode?.brawlStarsId }.distinct()

        val namedEventIds = eventEntities.filter { it.mapName != null }.map { it.brawlStarsId }
        val mapNameMessages = findMessages(MessageType.BATTLE_EVENT_NAME, namedEventIds)
        val modeNameMessages = findMessages(MessageType.BATTLE_EVENT_MODE_NAME, modeIds)
        val images =
            brawlStarsImageJpaRepository
                .findAllByTypeInAndBrawlStarsIdIn(
                    listOf(BrawlStarsImageType.BATTLE_EVENT_MAP, BrawlStarsImageType.BATTLE_EVENT_MODE_ICON),
                    eventIds + modeIds,
                ).associateBy { it.type to it.brawlStarsId }

        return eventEntities.map { eventEntity ->
            toBattleEvent(eventEntity, mapNameMessages, modeNameMessages, images)
        }
    }

    private fun toBattleEvent(
        eventEntity: BattleEventEntity,
        mapNameMessages: Map<Long, List<MessageEntity>>,
        modeNameMessages: Map<Long, List<MessageEntity>>,
        images: Map<Pair<BrawlStarsImageType, Long>, BrawlStarsImageEntity>,
    ): BattleEvent {
        val mode =
            eventEntity.mode?.let { modeEntity ->
                BattleEventMode(
                    id = BrawlStarsId(modeEntity.brawlStarsId),
                    name = toMessages(modeNameMessages[modeEntity.brawlStarsId]),
                    iconImageUrl = images[BrawlStarsImageType.BATTLE_EVENT_MODE_ICON to modeEntity.brawlStarsId]?.toImageUrl(),
                )
            }
        return BattleEvent(
            id = BrawlStarsId(eventEntity.brawlStarsId),
            mode = mode,
            mapName = toMessages(mapNameMessages[eventEntity.brawlStarsId]),
            brawlStarsMapName = eventEntity.mapName,
            mapImageUrl = images[BrawlStarsImageType.BATTLE_EVENT_MAP to eventEntity.brawlStarsId]?.toImageUrl(),
        )
    }

    private fun findMessages(
        type: MessageType,
        ids: List<Long>,
    ): Map<Long, List<MessageEntity>> {
        if (ids.isEmpty()) return emptyMap()
        return messageJpaRepository.findAllByTypeAndBrawlStarsIdIn(type, ids).groupBy { it.brawlStarsId }
    }

    private fun toMessages(entities: List<MessageEntity>?): Messages {
        if (entities.isNullOrEmpty()) return Messages(emptyMap())
        return Messages.create(entities.map { Message(it.lang, it.content) })
    }

    private fun BrawlStarsImageEntity.toImageUrl(): String = "${cloudFrontProperties.baseUrl}/$storedName"
}
