package com.imstargg.admin.brawlstars.application

import com.imstargg.admin.brawlstars.domain.Gear
import com.imstargg.admin.brawlstars.domain.ImageUpload
import com.imstargg.admin.brawlstars.implement.CloudFrontProperties
import com.imstargg.admin.brawlstars.implement.ImageStorage
import com.imstargg.admin.brawlstars.implement.deleteAfterCommit
import com.imstargg.admin.brawlstars.implement.toMessages
import com.imstargg.core.enums.GearRarity
import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.MessageEntity
import com.imstargg.infrastructure.db.core.brawlstars.MessageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.GearEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.GearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.MessageJpaRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
@Transactional(readOnly = true)
class GearService(
    private val gearJpaRepository: GearJpaRepository,
    private val messageJpaRepository: MessageJpaRepository,
    private val imageJpaRepository: BrawlStarsImageJpaRepository,
    private val imageStorage: ImageStorage,
    private val cloudFrontProperties: CloudFrontProperties,
) {
    fun findAll(): List<Gear> {
        val gears = gearJpaRepository.findAllByDeletedAtIsNull()
        val gearIds = gears.map { it.brawlStarsId }

        val messagesByBrawlStarsId =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.GEAR_NAME, gearIds)
                .groupBy { it.brawlStarsId }
        val imagesByBrawlStarsId =
            imageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(BrawlStarsImageType.GEAR, gearIds)
                .associateBy { it.brawlStarsId }

        return gears.map { gear ->
            Gear(
                brawlStarsId = gear.brawlStarsId,
                names = toMessages(messagesByBrawlStarsId[gear.brawlStarsId]),
                rarity = gear.rarity,
                imageUrl = imagesByBrawlStarsId[gear.brawlStarsId]?.let { cloudFrontProperties.imageUrl(it.storedName) },
            )
        }
    }

    @Transactional
    fun registerGear(
        brawlStarsId: Long,
        rarity: GearRarity,
        messages: Map<Language, String>,
    ) {
        gearJpaRepository.save(GearEntity(brawlStarsId, rarity))
        doUpdateMessages(MessageType.GEAR_NAME, brawlStarsId, messages)
    }

    @Transactional
    fun updateGearMessages(
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        doUpdateMessages(MessageType.GEAR_NAME, brawlStarsId, messages)
    }

    @Transactional
    fun uploadGearImage(
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        doUploadImage(BrawlStarsImageType.GEAR, brawlStarsId, upload)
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
