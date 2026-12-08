package com.imstargg.admin.brawlstars.application

import com.imstargg.admin.brawlstars.domain.Brawler
import com.imstargg.admin.brawlstars.domain.BrawlerDetail
import com.imstargg.admin.brawlstars.domain.ImageUpload
import com.imstargg.admin.brawlstars.implement.CloudFrontProperties
import com.imstargg.admin.brawlstars.implement.ImageStorage
import com.imstargg.admin.brawlstars.implement.deleteAfterCommit
import com.imstargg.admin.brawlstars.implement.toMessages
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.BuffyType
import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.MessageEntity
import com.imstargg.infrastructure.db.core.brawlstars.MessageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerGearEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BuffyEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.GadgetEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.HyperChargeEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.StarPowerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerGearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BuffyJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.GadgetJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.HyperChargeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.StarPowerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.MessageJpaRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock

@Service
@Transactional(readOnly = true)
class BrawlerService(
    private val brawlerJpaRepository: BrawlerJpaRepository,
    private val gadgetJpaRepository: GadgetJpaRepository,
    private val starPowerJpaRepository: StarPowerJpaRepository,
    private val hyperChargeJpaRepository: HyperChargeJpaRepository,
    private val brawlerGearJpaRepository: BrawlerGearJpaRepository,
    private val buffyJpaRepository: BuffyJpaRepository,
    private val messageJpaRepository: MessageJpaRepository,
    private val imageJpaRepository: BrawlStarsImageJpaRepository,
    private val imageStorage: ImageStorage,
    private val cloudFrontProperties: CloudFrontProperties,
    private val clock: Clock,
) {
    fun findAll(): List<Brawler> {
        val brawlers = brawlerJpaRepository.findAll().toList()
        val brawlerIds = brawlers.map { it.brawlStarsId }
        val messagesByBrawlStarsId =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.BRAWLER_NAME, brawlerIds)
                .groupBy { it.brawlStarsId }
        val imagesByBrawlStarsId =
            imageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(BrawlStarsImageType.BRAWLER_PORTRAIT, brawlerIds)
                .associateBy { it.brawlStarsId }

        return brawlers.map { brawler ->
            Brawler(
                brawlStarsId = brawler.brawlStarsId,
                names = toMessages(messagesByBrawlStarsId[brawler.brawlStarsId]),
                rarity = brawler.rarity,
                role = brawler.role,
                imageUrl = imagesByBrawlStarsId[brawler.brawlStarsId]?.toImageUrl(),
            )
        }
    }

    private fun BrawlStarsImageEntity.toImageUrl(): String = cloudFrontProperties.imageUrl(storedName)

    fun findDetail(brawlStarsId: Long): BrawlerDetail? {
        val brawler = brawlerJpaRepository.findByBrawlStarsId(brawlStarsId) ?: return null

        val starPowers = starPowerJpaRepository.findAllByBrawlerBrawlStarsIdAndDeletedAtIsNull(brawlStarsId)
        val gadgets = gadgetJpaRepository.findAllByBrawlerBrawlStarsIdAndDeletedAtIsNull(brawlStarsId)
        val hyperCharges = hyperChargeJpaRepository.findAllByBrawlerBrawlStarsIdAndDeletedAtIsNull(brawlStarsId)
        val brawlerGears = brawlerGearJpaRepository.findAllByBrawlerBrawlStarsIdAndDeletedAtIsNull(brawlStarsId)
        val buffies = buffyJpaRepository.findAllByBrawlerBrawlStarsId(brawlStarsId)

        val brawlerNameMessages =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.BRAWLER_NAME, listOf(brawlStarsId))
                .groupBy { it.brawlStarsId }
        val starPowerNameMessages =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.STAR_POWER_NAME, starPowers.map { it.brawlStarsId })
                .groupBy { it.brawlStarsId }
        val gadgetNameMessages =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.GADGET_NAME, gadgets.map { it.brawlStarsId })
                .groupBy { it.brawlStarsId }
        val hyperChargeNameMessages =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.HYPER_CHARGE_NAME, hyperCharges.map { it.brawlStarsId })
                .groupBy { it.brawlStarsId }
        val relevantTypes =
            listOf(
                BrawlStarsImageType.BRAWLER_PORTRAIT,
                BrawlStarsImageType.STAR_POWER,
                BrawlStarsImageType.GADGET,
                BrawlStarsImageType.HYPER_CHARGE,
                BrawlStarsImageType.BUFFY_GADGET,
                BrawlStarsImageType.BUFFY_STAR_POWER,
                BrawlStarsImageType.BUFFY_HYPER_CHARGE,
            )
        val relevantIds =
            listOf(brawlStarsId) +
                starPowers.map { it.brawlStarsId } +
                gadgets.map { it.brawlStarsId } +
                hyperCharges.map { it.brawlStarsId }
        val imagesByKey =
            imageJpaRepository
                .findAllByTypeInAndBrawlStarsIdIn(relevantTypes, relevantIds)
                .associateBy { it.type to it.brawlStarsId }

        return BrawlerDetail(
            brawlStarsId = brawler.brawlStarsId,
            names = toMessages(brawlerNameMessages[brawlStarsId]),
            rarity = brawler.rarity,
            role = brawler.role,
            imageUrl = imagesByKey[BrawlStarsImageType.BRAWLER_PORTRAIT to brawlStarsId]?.toImageUrl(),
            buffies =
                buffies.map { buffy ->
                    BrawlerDetail.Buffy(
                        type = buffy.type,
                        imageUrl = imagesByKey[BrawlStarsImageType.ofBuffy(buffy.type) to brawlStarsId]?.toImageUrl(),
                    )
                },
            starPowers =
                starPowers.map { sp ->
                    BrawlerDetail.StarPower(
                        brawlStarsId = sp.brawlStarsId,
                        names = toMessages(starPowerNameMessages[sp.brawlStarsId]),
                        imageUrl = imagesByKey[BrawlStarsImageType.STAR_POWER to sp.brawlStarsId]?.toImageUrl(),
                    )
                },
            gadgets =
                gadgets.map { gd ->
                    BrawlerDetail.Gadget(
                        brawlStarsId = gd.brawlStarsId,
                        names = toMessages(gadgetNameMessages[gd.brawlStarsId]),
                        imageUrl = imagesByKey[BrawlStarsImageType.GADGET to gd.brawlStarsId]?.toImageUrl(),
                    )
                },
            hyperCharges =
                hyperCharges.map { hc ->
                    BrawlerDetail.HyperCharge(
                        brawlStarsId = hc.brawlStarsId,
                        names = toMessages(hyperChargeNameMessages[hc.brawlStarsId]),
                        imageUrl = imagesByKey[BrawlStarsImageType.HYPER_CHARGE to hc.brawlStarsId]?.toImageUrl(),
                    )
                },
            linkedGearBrawlStarsIds = brawlerGears.map { it.gearBrawlStarsId }.toSet(),
        )
    }

    @Transactional
    fun registerBrawler(
        brawlStarsId: Long,
        rarity: BrawlerRarity,
        role: BrawlerRole,
        messages: Map<Language, String>,
        gearBrawlStarsIds: Set<Long>,
    ) {
        brawlerJpaRepository.save(BrawlerEntity(brawlStarsId, rarity, role))
        doUpdateMessages(MessageType.BRAWLER_NAME, brawlStarsId, messages)
        gearBrawlStarsIds.forEach { gearId ->
            brawlerGearJpaRepository.save(BrawlerGearEntity(brawlStarsId, gearId))
        }
    }

    @Transactional
    fun registerStarPower(
        brawlerBrawlStarsId: Long,
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        starPowerJpaRepository.save(StarPowerEntity(brawlStarsId, brawlerBrawlStarsId))
        doUpdateMessages(MessageType.STAR_POWER_NAME, brawlStarsId, messages)
    }

    @Transactional
    fun registerGadget(
        brawlerBrawlStarsId: Long,
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        gadgetJpaRepository.save(GadgetEntity(brawlStarsId, brawlerBrawlStarsId))
        doUpdateMessages(MessageType.GADGET_NAME, brawlStarsId, messages)
    }

    @Transactional
    fun registerHyperCharge(
        brawlerBrawlStarsId: Long,
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        hyperChargeJpaRepository.save(HyperChargeEntity(brawlStarsId, brawlerBrawlStarsId))
        doUpdateMessages(MessageType.HYPER_CHARGE_NAME, brawlStarsId, messages)
    }

    @Transactional
    fun updateBrawlerMessages(
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        doUpdateMessages(MessageType.BRAWLER_NAME, brawlStarsId, messages)
    }

    @Transactional
    fun updateStarPowerMessages(
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        doUpdateMessages(MessageType.STAR_POWER_NAME, brawlStarsId, messages)
    }

    @Transactional
    fun updateGadgetMessages(
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        doUpdateMessages(MessageType.GADGET_NAME, brawlStarsId, messages)
    }

    @Transactional
    fun updateHyperChargeMessages(
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        doUpdateMessages(MessageType.HYPER_CHARGE_NAME, brawlStarsId, messages)
    }

    @Transactional
    fun uploadBrawlerImage(
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        doUploadImage(BrawlStarsImageType.BRAWLER_PORTRAIT, brawlStarsId, upload)
    }

    @Transactional
    fun registerBuffy(
        brawlerBrawlStarsId: Long,
        type: BuffyType,
    ) {
        require(buffyJpaRepository.findByBrawlerBrawlStarsIdAndType(brawlerBrawlStarsId, type) == null) {
            "이미 등록된 버피입니다: brawlerBrawlStarsId=$brawlerBrawlStarsId, type=$type"
        }
        buffyJpaRepository.save(BuffyEntity(brawlerBrawlStarsId, type))
    }

    @Transactional
    fun uploadBuffyImage(
        brawlerBrawlStarsId: Long,
        buffyType: BuffyType,
        upload: ImageUpload,
    ) {
        requireNotNull(buffyJpaRepository.findByBrawlerBrawlStarsIdAndType(brawlerBrawlStarsId, buffyType)) {
            "등록되지 않은 버피입니다: brawlerBrawlStarsId=$brawlerBrawlStarsId, type=$buffyType"
        }
        doUploadImage(BrawlStarsImageType.ofBuffy(buffyType), brawlerBrawlStarsId, upload)
    }

    @Transactional
    fun deleteBuffy(
        brawlerBrawlStarsId: Long,
        buffyType: BuffyType,
    ) {
        val imageType = BrawlStarsImageType.ofBuffy(buffyType)
        val existingImage = imageJpaRepository.findByTypeAndBrawlStarsId(imageType, brawlerBrawlStarsId)
        buffyJpaRepository.deleteByBrawlerBrawlStarsIdAndType(brawlerBrawlStarsId, buffyType)
        imageJpaRepository.deleteByTypeAndBrawlStarsId(imageType, brawlerBrawlStarsId)
        if (existingImage != null) {
            imageStorage.deleteAfterCommit(existingImage.storedName)
        }
    }

    @Transactional
    fun uploadStarPowerImage(
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        doUploadImage(BrawlStarsImageType.STAR_POWER, brawlStarsId, upload)
    }

    @Transactional
    fun uploadGadgetImage(
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        doUploadImage(BrawlStarsImageType.GADGET, brawlStarsId, upload)
    }

    @Transactional
    fun uploadHyperChargeImage(
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        doUploadImage(BrawlStarsImageType.HYPER_CHARGE, brawlStarsId, upload)
    }

    /**
     * 연결 해제된 기어는 행을 지우지 않고 soft-delete 한다 — 브롤스타즈 API 가 게임에서 제거된 기어를
     * 계속 응답하므로, 행을 지우면 `brawlerSyncJob` 이 매번 "기어 추가"로 감지한다.
     * (브롤러, 기어) 유니크 인덱스 때문에 다시 연결할 때는 새 행 대신 기존 행을 복구한다.
     */
    @Transactional
    fun updateBrawlerGears(
        brawlerBrawlStarsId: Long,
        gearBrawlStarsIds: Set<Long>,
    ) {
        val existingByGearId =
            brawlerGearJpaRepository
                .findAllByBrawlerBrawlStarsId(brawlerBrawlStarsId)
                .associateBy { it.gearBrawlStarsId }

        existingByGearId.values
            .filter { it.gearBrawlStarsId !in gearBrawlStarsIds && !it.isDeleted }
            .forEach { it.delete(clock) }
        gearBrawlStarsIds.forEach { gearId ->
            val existing = existingByGearId[gearId]
            if (existing == null) {
                brawlerGearJpaRepository.save(BrawlerGearEntity(brawlerBrawlStarsId, gearId))
            } else if (existing.isDeleted) {
                existing.restore()
            }
        }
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
