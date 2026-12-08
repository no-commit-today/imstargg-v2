package com.imstargg.api.brawlstars.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.Message
import com.imstargg.api.brawlstars.domain.Messages
import com.imstargg.api.brawlstars.domain.brawler.Brawler
import com.imstargg.api.brawlstars.domain.brawler.BrawlerItems
import com.imstargg.api.brawlstars.domain.brawler.Buffies
import com.imstargg.api.brawlstars.domain.brawler.Buffy
import com.imstargg.api.brawlstars.domain.brawler.Gadget
import com.imstargg.api.brawlstars.domain.brawler.Gear
import com.imstargg.api.brawlstars.domain.brawler.HyperCharge
import com.imstargg.api.brawlstars.domain.brawler.StarPower
import com.imstargg.api.brawlstars.implement.CloudFrontProperties
import com.imstargg.core.enums.BuffyType
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.MessageEntity
import com.imstargg.infrastructure.db.core.brawlstars.MessageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.GadgetEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.GearEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.HyperChargeEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.StarPowerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerGearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BuffyJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.GadgetJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.GearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.HyperChargeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.StarPowerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.MessageJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
@Transactional(readOnly = true)
class BrawlerRepository(
    private val brawlerJpaRepository: BrawlerJpaRepository,
    private val gadgetJpaRepository: GadgetJpaRepository,
    private val starPowerJpaRepository: StarPowerJpaRepository,
    private val gearJpaRepository: GearJpaRepository,
    private val hyperChargeJpaRepository: HyperChargeJpaRepository,
    private val brawlerGearJpaRepository: BrawlerGearJpaRepository,
    private val buffyJpaRepository: BuffyJpaRepository,
    private val messageJpaRepository: MessageJpaRepository,
    private val brawlStarsImageJpaRepository: BrawlStarsImageJpaRepository,
    private val cloudFrontProperties: CloudFrontProperties,
) {
    fun findAll(): List<Brawler> {
        val brawlerEntities = brawlerJpaRepository.findAll().toList()
        val brawlerIds = brawlerEntities.map { it.brawlStarsId }
        val brawlerNames =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.BRAWLER_NAME, brawlerIds)
                .groupBy { it.brawlStarsId }
        val imagesByKey =
            brawlStarsImageJpaRepository
                .findAllByTypeIn(BRAWLER_IMAGE_TYPES)
                .associateBy { it.type to it.brawlStarsId }

        return brawlerEntities.map { entity ->
            Brawler(
                id = BrawlStarsId(entity.brawlStarsId),
                name = toMessages(brawlerNames[entity.brawlStarsId]),
                rarity = entity.rarity,
                role = entity.role,
                portraitImageUrl = imagesByKey[BrawlStarsImageType.BRAWLER_PORTRAIT to entity.brawlStarsId]?.toImageUrl(),
                pinImageUrl = imagesByKey[BrawlStarsImageType.BRAWLER_PIN to entity.brawlStarsId]?.toImageUrl(),
            )
        }
    }

    /**
     * 하위 항목(가젯·스타파워·기어·하이퍼차지)은 게임에서 제거된(soft-delete) 항목을 제외한다.
     * 브롤러 자체는 과거 전투 표시를 위해 삭제 여부와 무관하게 포함한다 ([findAll] 과 동일).
     */
    fun findAllBrawlerItems(): Map<BrawlStarsId, BrawlerItems> {
        val brawlerEntities = brawlerJpaRepository.findAll().toList()
        val gadgetEntities = gadgetJpaRepository.findAllByDeletedAtIsNull()
        val starPowerEntities = starPowerJpaRepository.findAllByDeletedAtIsNull()
        val gearEntities = gearJpaRepository.findAllByDeletedAtIsNull()
        val hyperChargeEntities = hyperChargeJpaRepository.findAllByDeletedAtIsNull()
        val brawlerGearEntities = brawlerGearJpaRepository.findAllByDeletedAtIsNull()

        val brawlerIds = brawlerEntities.map { it.brawlStarsId }
        val gadgetIds = gadgetEntities.map { it.brawlStarsId }
        val starPowerIds = starPowerEntities.map { it.brawlStarsId }
        val gearIds = gearEntities.map { it.brawlStarsId }
        val hyperChargeIds = hyperChargeEntities.map { it.brawlStarsId }

        val gadgetNames =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.GADGET_NAME, gadgetIds)
                .groupBy { it.brawlStarsId }
        val starPowerNames =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.STARPOWER_NAME, starPowerIds)
                .groupBy { it.brawlStarsId }
        val gearNames =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.GEAR_NAME, gearIds)
                .groupBy { it.brawlStarsId }
        val hyperChargeNames =
            messageJpaRepository
                .findAllByTypeAndBrawlStarsIdIn(MessageType.HYPERCHARGE_NAME, hyperChargeIds)
                .groupBy { it.brawlStarsId }

        val imagesByKey =
            brawlStarsImageJpaRepository
                .findAllByTypeIn(ITEM_IMAGE_TYPES)
                .associateBy { it.type to it.brawlStarsId }

        val gadgetsByBrawlerId = gadgetEntities.groupBy { it.brawlerBrawlStarsId }
        val starPowersByBrawlerId = starPowerEntities.groupBy { it.brawlerBrawlStarsId }
        val hyperChargesByBrawlerId = hyperChargeEntities.groupBy { it.brawlerBrawlStarsId }
        val gearsByBrawlerId = brawlerGearEntities.groupBy { it.brawlerBrawlStarsId }
        val gearsById = gearEntities.associateBy { it.brawlStarsId }
        val buffiesByBrawlerId =
            buffyJpaRepository
                .findAllByBrawlerBrawlStarsIdIn(brawlerIds)
                .groupBy { it.brawlerBrawlStarsId }

        return brawlerEntities.associate { brawlerEntity ->
            val brawlerId = brawlerEntity.brawlStarsId

            val buffiesByType =
                (buffiesByBrawlerId[brawlerId] ?: emptyList()).associate { buffyEntity ->
                    buffyEntity.type to
                        Buffy(
                            type = buffyEntity.type,
                            imageUrl = imagesByKey[buffyEntity.type.toImageType() to brawlerId]?.toImageUrl(),
                        )
                }
            val buffies =
                buffiesByType[BuffyType.GADGET]?.let { gadget ->
                    val starPower = buffiesByType[BuffyType.STAR_POWER] ?: return@let null
                    val hyperCharge = buffiesByType[BuffyType.HYPER_CHARGE] ?: return@let null
                    Buffies(gadget = gadget, starPower = starPower, hyperCharge = hyperCharge)
                }

            BrawlStarsId(brawlerId) to
                BrawlerItems(
                    gadgets =
                        (gadgetsByBrawlerId[brawlerId] ?: emptyList()).map { toGadget(it, gadgetNames, imagesByKey) },
                    gears =
                        (gearsByBrawlerId[brawlerId] ?: emptyList())
                            .mapNotNull { gearsById[it.gearBrawlStarsId] }
                            .map { toGear(it, gearNames, imagesByKey) },
                    starPowers =
                        (starPowersByBrawlerId[brawlerId] ?: emptyList()).map { toStarPower(it, starPowerNames, imagesByKey) },
                    hyperCharge =
                        (hyperChargesByBrawlerId[brawlerId] ?: emptyList())
                            .firstOrNull()
                            ?.let { toHyperCharge(it, hyperChargeNames, imagesByKey) },
                    buffies = buffies,
                )
        }
    }

    private fun BuffyType.toImageType(): BrawlStarsImageType =
        when (this) {
            BuffyType.GADGET -> BrawlStarsImageType.BUFFY_GADGET
            BuffyType.STAR_POWER -> BrawlStarsImageType.BUFFY_STAR_POWER
            BuffyType.HYPER_CHARGE -> BrawlStarsImageType.BUFFY_HYPER_CHARGE
        }

    private fun toMessages(entities: List<MessageEntity>?): Messages {
        if (entities.isNullOrEmpty()) return Messages(emptyMap())
        return Messages.create(entities.map { Message(it.lang, it.content) })
    }

    private fun toGadget(
        entity: GadgetEntity,
        names: Map<Long, List<MessageEntity>>,
        images: Map<Pair<BrawlStarsImageType, Long>, BrawlStarsImageEntity>,
    ): Gadget =
        Gadget(
            id = BrawlStarsId(entity.brawlStarsId),
            name = toMessages(names[entity.brawlStarsId]),
            imageUrl = images[BrawlStarsImageType.GADGET to entity.brawlStarsId]?.toImageUrl(),
            buffyStateImageUrl = images[BrawlStarsImageType.GADGET_BUFFY_STATE to entity.brawlStarsId]?.toImageUrl(),
        )

    private fun toGear(
        entity: GearEntity,
        names: Map<Long, List<MessageEntity>>,
        images: Map<Pair<BrawlStarsImageType, Long>, BrawlStarsImageEntity>,
    ): Gear =
        Gear(
            id = BrawlStarsId(entity.brawlStarsId),
            rarity = entity.rarity,
            name = toMessages(names[entity.brawlStarsId]),
            imageUrl = images[BrawlStarsImageType.GEAR to entity.brawlStarsId]?.toImageUrl(),
        )

    private fun toStarPower(
        entity: StarPowerEntity,
        names: Map<Long, List<MessageEntity>>,
        images: Map<Pair<BrawlStarsImageType, Long>, BrawlStarsImageEntity>,
    ): StarPower =
        StarPower(
            id = BrawlStarsId(entity.brawlStarsId),
            name = toMessages(names[entity.brawlStarsId]),
            imageUrl = images[BrawlStarsImageType.STARPOWER to entity.brawlStarsId]?.toImageUrl(),
            buffyStateImageUrl = images[BrawlStarsImageType.STAR_POWER_BUFFY_STATE to entity.brawlStarsId]?.toImageUrl(),
        )

    private fun toHyperCharge(
        entity: HyperChargeEntity,
        names: Map<Long, List<MessageEntity>>,
        images: Map<Pair<BrawlStarsImageType, Long>, BrawlStarsImageEntity>,
    ): HyperCharge =
        HyperCharge(
            id = BrawlStarsId(entity.brawlStarsId),
            name = toMessages(names[entity.brawlStarsId]),
            imageUrl = images[BrawlStarsImageType.HYPERCHARGE to entity.brawlStarsId]?.toImageUrl(),
            buffyStateImageUrl = images[BrawlStarsImageType.HYPER_CHARGE_BUFFY_STATE to entity.brawlStarsId]?.toImageUrl(),
        )

    private fun BrawlStarsImageEntity.toImageUrl(): String = "${cloudFrontProperties.baseUrl}/$storedName"

    companion object {
        private val BRAWLER_IMAGE_TYPES =
            listOf(
                BrawlStarsImageType.BRAWLER_PORTRAIT,
                BrawlStarsImageType.BRAWLER_PIN,
            )

        private val ITEM_IMAGE_TYPES =
            listOf(
                BrawlStarsImageType.GADGET,
                BrawlStarsImageType.GEAR,
                BrawlStarsImageType.STARPOWER,
                BrawlStarsImageType.HYPERCHARGE,
                BrawlStarsImageType.BUFFY_GADGET,
                BrawlStarsImageType.BUFFY_STAR_POWER,
                BrawlStarsImageType.BUFFY_HYPER_CHARGE,
                BrawlStarsImageType.GADGET_BUFFY_STATE,
                BrawlStarsImageType.STAR_POWER_BUFFY_STATE,
                BrawlStarsImageType.HYPER_CHARGE_BUFFY_STATE,
            )
    }
}
