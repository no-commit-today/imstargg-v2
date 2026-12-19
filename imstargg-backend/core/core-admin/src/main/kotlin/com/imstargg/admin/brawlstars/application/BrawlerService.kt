package com.imstargg.admin.brawlstars.application

import com.imstargg.admin.brawlstars.domain.ImageUpload
import com.imstargg.admin.brawlstars.implement.ImageStorage
import com.imstargg.admin.brawlstars.implement.ImageUploader
import com.imstargg.admin.brawlstars.implement.deleteAfterCommit
import com.imstargg.admin.brawlstars.implement.updateMessages
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.BuffyType
import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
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

/**
 * 관리자 브롤러 화면의 등록·수정·이미지 업로드. 조회는 [BrawlerQueryService] 가 맡는다.
 *
 * 이미지 업로드 메서드는 저장소에 올리는 일을 트랜잭션 밖에서 하도록 트랜잭션을 걸지 않는다([ImageUploader]).
 */
@Service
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
    private val imageUploader: ImageUploader,
    private val clock: Clock,
) {
    @Transactional
    fun registerBrawler(
        brawlStarsId: Long,
        rarity: BrawlerRarity,
        role: BrawlerRole,
        messages: Map<Language, String>,
        gearBrawlStarsIds: Set<Long>,
    ) {
        brawlerJpaRepository.save(BrawlerEntity(brawlStarsId = brawlStarsId, rarity = rarity, role = role))
        messageJpaRepository.updateMessages(type = MessageType.BRAWLER_NAME, brawlStarsId = brawlStarsId, messages = messages)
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
        messageJpaRepository.updateMessages(type = MessageType.STAR_POWER_NAME, brawlStarsId = brawlStarsId, messages = messages)
    }

    @Transactional
    fun registerGadget(
        brawlerBrawlStarsId: Long,
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        gadgetJpaRepository.save(GadgetEntity(brawlStarsId, brawlerBrawlStarsId))
        messageJpaRepository.updateMessages(type = MessageType.GADGET_NAME, brawlStarsId = brawlStarsId, messages = messages)
    }

    @Transactional
    fun registerHyperCharge(
        brawlerBrawlStarsId: Long,
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        hyperChargeJpaRepository.save(HyperChargeEntity(brawlStarsId, brawlerBrawlStarsId))
        messageJpaRepository.updateMessages(type = MessageType.HYPER_CHARGE_NAME, brawlStarsId = brawlStarsId, messages = messages)
    }

    @Transactional
    fun updateBrawlerMessages(
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        messageJpaRepository.updateMessages(type = MessageType.BRAWLER_NAME, brawlStarsId = brawlStarsId, messages = messages)
    }

    @Transactional
    fun updateStarPowerMessages(
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        messageJpaRepository.updateMessages(type = MessageType.STAR_POWER_NAME, brawlStarsId = brawlStarsId, messages = messages)
    }

    @Transactional
    fun updateGadgetMessages(
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        messageJpaRepository.updateMessages(type = MessageType.GADGET_NAME, brawlStarsId = brawlStarsId, messages = messages)
    }

    @Transactional
    fun updateHyperChargeMessages(
        brawlStarsId: Long,
        messages: Map<Language, String>,
    ) {
        messageJpaRepository.updateMessages(type = MessageType.HYPER_CHARGE_NAME, brawlStarsId = brawlStarsId, messages = messages)
    }

    fun uploadBrawlerImage(
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        imageUploader.upload(type = BrawlStarsImageType.BRAWLER_PORTRAIT, brawlStarsId = brawlStarsId, upload = upload)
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

    fun uploadBuffyImage(
        brawlerBrawlStarsId: Long,
        buffyType: BuffyType,
        upload: ImageUpload,
    ) {
        requireNotNull(buffyJpaRepository.findByBrawlerBrawlStarsIdAndType(brawlerBrawlStarsId, buffyType)) {
            "등록되지 않은 버피입니다: brawlerBrawlStarsId=$brawlerBrawlStarsId, type=$buffyType"
        }
        imageUploader.upload(type = BrawlStarsImageType.ofBuffy(buffyType), brawlStarsId = brawlerBrawlStarsId, upload = upload)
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

    fun uploadStarPowerImage(
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        imageUploader.upload(type = BrawlStarsImageType.STAR_POWER, brawlStarsId = brawlStarsId, upload = upload)
    }

    fun uploadGadgetImage(
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        imageUploader.upload(type = BrawlStarsImageType.GADGET, brawlStarsId = brawlStarsId, upload = upload)
    }

    fun uploadHyperChargeImage(
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        imageUploader.upload(type = BrawlStarsImageType.HYPER_CHARGE, brawlStarsId = brawlStarsId, upload = upload)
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
}
