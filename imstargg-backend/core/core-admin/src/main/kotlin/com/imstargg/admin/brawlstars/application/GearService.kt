package com.imstargg.admin.brawlstars.application

import com.imstargg.admin.brawlstars.domain.Gear
import com.imstargg.admin.brawlstars.domain.ImageUpload
import com.imstargg.admin.brawlstars.implement.CloudFrontProperties
import com.imstargg.admin.brawlstars.implement.ImageUploader
import com.imstargg.admin.brawlstars.implement.toMessages
import com.imstargg.admin.brawlstars.implement.updateMessages
import com.imstargg.core.enums.GearRarity
import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.MessageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.GearEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.GearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.MessageJpaRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class GearService(
    private val gearJpaRepository: GearJpaRepository,
    private val messageJpaRepository: MessageJpaRepository,
    private val imageJpaRepository: BrawlStarsImageJpaRepository,
    private val imageUploader: ImageUploader,
    private val cloudFrontProperties: CloudFrontProperties,
) {
    @Transactional(readOnly = true)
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
        messageJpaRepository.updateMessages(type = MessageType.GEAR_NAME, brawlStarsId = brawlStarsId, messages = messages)
    }

    @Transactional
    fun updateGearMessages(
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        messageJpaRepository.updateMessages(type = MessageType.GEAR_NAME, brawlStarsId = brawlStarsId, messages = messages)
    }

    fun uploadGearImage(
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        imageUploader.upload(type = BrawlStarsImageType.GEAR, brawlStarsId = brawlStarsId, upload = upload)
    }
}
