package com.imstargg.admin.brawlstars.application

import com.imstargg.admin.brawlstars.domain.BattleEvent
import com.imstargg.admin.brawlstars.domain.BattleEventMode
import com.imstargg.admin.brawlstars.domain.ImageUpload
import com.imstargg.admin.brawlstars.implement.CloudFrontProperties
import com.imstargg.admin.brawlstars.implement.ImageStorage
import com.imstargg.admin.brawlstars.implement.deleteAfterCommit
import com.imstargg.admin.brawlstars.implement.toMessages
import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.MessageEntity
import com.imstargg.infrastructure.db.core.brawlstars.MessageType
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventModeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.MessageJpaRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
@Transactional(readOnly = true)
class BattleEventService(
    private val battleEventJpaRepository: BattleEventJpaRepository,
    private val battleEventModeJpaRepository: BattleEventModeJpaRepository,
    private val messageJpaRepository: MessageJpaRepository,
    private val imageJpaRepository: BrawlStarsImageJpaRepository,
    private val imageStorage: ImageStorage,
    private val cloudFrontProperties: CloudFrontProperties,
) {
    fun findAllEvents(): List<BattleEvent> {
        val events = battleEventJpaRepository.findAll().toList()
        val eventIds = events.filter { it.mapName != null }.map { it.brawlStarsId }
        val messagesByBrawlStarsId =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.BATTLE_EVENT_NAME, eventIds)
                .groupBy { it.brawlStarsId }

        val imagesByBrawlStarsId =
            imageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(BrawlStarsImageType.BATTLE_EVENT_MAP, events.map { it.brawlStarsId })
                .associateBy { it.brawlStarsId }

        return events.map { event ->
            BattleEvent(
                brawlStarsId = event.brawlStarsId,
                modeBrawlStarsName = event.mode?.brawlStarsName,
                mapName = event.mapName,
                mapNames = if (event.mapName != null) toMessages(messagesByBrawlStarsId[event.brawlStarsId]) else emptyMap(),
                mapImageUrl = imagesByBrawlStarsId[event.brawlStarsId]?.let { cloudFrontProperties.imageUrl(it.storedName) },
                createdAt = event.createdAt,
            )
        }
    }

    fun findAllModes(): List<BattleEventMode> {
        val modes = battleEventModeJpaRepository.findAll().toList()
        val modeIds = modes.map { it.brawlStarsId }

        val messagesByBrawlStarsId =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.BATTLE_EVENT_MODE_NAME, modeIds)
                .groupBy { it.brawlStarsId }
        val imagesByBrawlStarsId =
            imageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(BrawlStarsImageType.BATTLE_EVENT_MODE_ICON, modeIds)
                .associateBy { it.brawlStarsId }

        return modes.map { mode ->
            BattleEventMode(
                brawlStarsId = mode.brawlStarsId,
                brawlStarsName = mode.brawlStarsName,
                names = toMessages(messagesByBrawlStarsId[mode.brawlStarsId]),
                iconImageUrl = imagesByBrawlStarsId[mode.brawlStarsId]?.let { cloudFrontProperties.imageUrl(it.storedName) },
            )
        }
    }

    @Transactional
    fun registerMode(
        brawlStarsId: Long,
        brawlStarsName: String,
        messages: Map<Language, String>,
    ) {
        battleEventModeJpaRepository.save(
            BattleEventModeEntity(
                brawlStarsId = brawlStarsId,
                brawlStarsName = brawlStarsName,
            ),
        )
        doUpdateMessages(MessageType.BATTLE_EVENT_MODE_NAME, brawlStarsId, messages)
    }

    @Transactional
    fun registerEvent(
        brawlStarsId: Long,
        modeBrawlStarsId: Long?,
        mapName: String?,
        mapNames: Map<Language, String>,
    ) {
        val mode = modeBrawlStarsId?.let { battleEventModeJpaRepository.findByBrawlStarsId(it) }
        battleEventJpaRepository.save(BattleEventEntity(brawlStarsId, mode, mapName))
        doUpdateMessages(MessageType.BATTLE_EVENT_NAME, brawlStarsId, mapNames)
    }

    @Transactional
    fun updateModeMessages(
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        doUpdateMessages(MessageType.BATTLE_EVENT_MODE_NAME, brawlStarsId, messages)
    }

    @Transactional
    fun updateEventMessages(
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        doUpdateMessages(MessageType.BATTLE_EVENT_NAME, brawlStarsId, messages)
    }

    @Transactional
    fun uploadModeImage(
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        doUploadImage(BrawlStarsImageType.BATTLE_EVENT_MODE_ICON, brawlStarsId, upload)
    }

    private fun doUpdateMessages(
        type: MessageType,
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        messageJpaRepository.deleteAllByTypeAndBrawlStarsId(type, brawlStarsId)
        messageJpaRepository.flush()
        messages.filter { it.value.isNotBlank() }.forEach { (lang, content) ->
            messageJpaRepository.save(MessageEntity(type, brawlStarsId, lang, content))
        }
    }

    private fun doUploadImage(
        type: BrawlStarsImageType,
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        val storedName = BrawlStarsImageEntity.storedName(type, brawlStarsId, upload.ext)
        val existing = imageJpaRepository.findByTypeAndBrawlStarsId(type, brawlStarsId)
        imageStorage.upload(storedName, upload.inputStream, upload.contentType)
        imageJpaRepository.deleteByTypeAndBrawlStarsId(type, brawlStarsId)
        imageJpaRepository.flush()
        imageJpaRepository.save(BrawlStarsImageEntity(type, brawlStarsId, storedName))
        if (existing != null && existing.storedName != storedName) {
            imageStorage.deleteAfterCommit(existing.storedName)
        }
    }
}
