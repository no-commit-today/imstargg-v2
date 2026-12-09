package com.imstargg.admin.brawlstars.application

import com.imstargg.admin.brawlstars.domain.Brawler
import com.imstargg.admin.brawlstars.domain.BrawlerDetail
import com.imstargg.admin.brawlstars.implement.CloudFrontProperties
import com.imstargg.admin.brawlstars.implement.toMessages
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.MessageType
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

/** 관리자 브롤러 화면의 조회. 등록·수정·이미지 업로드는 [BrawlerService] 가 맡는다. */
@Service
@Transactional(readOnly = true)
class BrawlerQueryService(
    private val brawlerJpaRepository: BrawlerJpaRepository,
    private val gadgetJpaRepository: GadgetJpaRepository,
    private val starPowerJpaRepository: StarPowerJpaRepository,
    private val hyperChargeJpaRepository: HyperChargeJpaRepository,
    private val brawlerGearJpaRepository: BrawlerGearJpaRepository,
    private val buffyJpaRepository: BuffyJpaRepository,
    private val messageJpaRepository: MessageJpaRepository,
    private val imageJpaRepository: BrawlStarsImageJpaRepository,
    private val cloudFrontProperties: CloudFrontProperties,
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
}
