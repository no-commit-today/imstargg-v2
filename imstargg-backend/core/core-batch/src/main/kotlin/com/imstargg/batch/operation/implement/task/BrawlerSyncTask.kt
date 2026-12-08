package com.imstargg.batch.operation.implement.task

import com.imstargg.batch.operation.domain.BrawlerChange
import com.imstargg.batch.operation.domain.BrawlerChangeDetector
import com.imstargg.batch.operation.domain.BrawlerItemRef
import com.imstargg.batch.operation.domain.BrawlerItemType
import com.imstargg.batch.operation.domain.BrawlerSnapshot
import com.imstargg.batch.operation.domain.StoredBrawlers
import com.imstargg.batch.operation.implement.OperationJobNames
import com.imstargg.batch.support.alert.AlertCommand
import com.imstargg.batch.support.alert.AlertManager
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerItemType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlStarsApiBrawlerItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlStarsApiBrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerGearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.GadgetJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.HyperChargeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.StarPowerJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import tools.jackson.databind.json.JsonMapper

private val log = KotlinLogging.logger {}

/**
 * brawlstars 가 받아 둔 공식 API 의 마지막 브롤러 목록과 등록된 브롤러를 비교해 브롤러/하위 항목의 생성·삭제를 감지하고 알림만 발송한다.
 * 저장된 목록이 비어 있으면(첫 수집 전, 또는 API 가 빈 목록을 준 날) 감지하지 않는다 — 등록된 브롤러가 모두 삭제로 알려지는 것을 막는다.
 * DB 반영은 하지 않는다 — 브롤러 등록은 core-admin 에서 관리자가 수동으로 수행한다(이미지·다국어 이름 등 수작업 필요).
 */
@Component
class BrawlerSyncTask(
    private val apiBrawlerJpaRepository: BrawlStarsApiBrawlerJpaRepository,
    private val apiBrawlerItemJpaRepository: BrawlStarsApiBrawlerItemJpaRepository,
    private val brawlerJpaRepository: BrawlerJpaRepository,
    private val starPowerJpaRepository: StarPowerJpaRepository,
    private val gadgetJpaRepository: GadgetJpaRepository,
    private val hyperChargeJpaRepository: HyperChargeJpaRepository,
    private val brawlerGearJpaRepository: BrawlerGearJpaRepository,
    private val alertManager: AlertManager,
) {
    private val changeDetector = BrawlerChangeDetector()

    fun sync() {
        val apiBrawlerEntities = apiBrawlerJpaRepository.findAll()
        val collectedAt = apiBrawlerEntities.maxOfOrNull { it.collectedAt }
        log.info { "[$JOB_NAME] 시작 - 저장된 목록 수집 시각=$collectedAt" }
        if (apiBrawlerEntities.isEmpty()) {
            log.warn { "[$JOB_NAME] 저장된 브롤러 목록이 비어 있어 감지하지 않는다" }
            alertEmptyList()
            return
        }
        val apiBrawlers = toApiBrawlers(apiBrawlerEntities)
        val changes =
            changeDetector.detect(
                apiBrawlers = apiBrawlers,
                stored = loadStoredBrawlers(),
            )

        val addedBrawlers = changes.filterIsInstance<BrawlerChange.BrawlerAdded>()
        val removedBrawlers = changes.filterIsInstance<BrawlerChange.BrawlerRemoved>()
        val itemChanges = changes - addedBrawlers.toSet() - removedBrawlers.toSet()

        alertAddedBrawlers(addedBrawlers, apiBrawlers.associateBy { it.id })
        alertRemovedBrawlers(removedBrawlers)
        alertItemChanges(itemChanges)
        log.info {
            "[$JOB_NAME] 완료 - 저장된 목록 수집 시각=$collectedAt, 신규: ${addedBrawlers.size}건, 삭제: ${removedBrawlers.size}건, 항목 변경: ${itemChanges.size}건"
        }
    }

    private fun alertEmptyList() {
        alertManager.alert(
            AlertCommand
                .builder()
                .warn()
                .title("[$JOB_NAME] 저장된 브롤러 목록이 없어 감지를 건너뜀")
                .content(
                    "공식 API 목록 수집(brawlStarsApiListSyncJob, CronJob brawlstars-api-list-sync)이 " +
                        "한 번도 성공하지 못했거나 저장된 목록이 비어 있다. 수집 잡의 실행 이력과 로그를 확인한다.",
                ).build(),
        )
    }

    private fun toApiBrawlers(apiBrawlerEntities: List<BrawlStarsApiBrawlerEntity>): List<BrawlerSnapshot> {
        val itemsByBrawler = apiBrawlerItemJpaRepository.findAll().groupBy { it.brawlerBrawlStarsId }
        return apiBrawlerEntities.map { brawler ->
            val items = itemsByBrawler[brawler.brawlStarsId].orEmpty()
            BrawlerSnapshot(
                id = brawler.brawlStarsId,
                name = brawler.name,
                items =
                    BrawlerItemType.entries.associateWith { itemType ->
                        items
                            .filter { it.type.toItemType() == itemType }
                            .map { BrawlerItemRef(id = it.brawlStarsId, name = it.name) }
                            .toSet()
                    },
            )
        }
    }

    private fun BrawlStarsApiBrawlerItemType.toItemType(): BrawlerItemType =
        when (this) {
            BrawlStarsApiBrawlerItemType.STAR_POWER -> BrawlerItemType.STAR_POWER
            BrawlStarsApiBrawlerItemType.GADGET -> BrawlerItemType.GADGET
            BrawlStarsApiBrawlerItemType.HYPER_CHARGE -> BrawlerItemType.HYPER_CHARGE
            BrawlStarsApiBrawlerItemType.GEAR -> BrawlerItemType.GEAR
        }

    /**
     * 삭제(soft-delete)된 행까지 모두 읽어 활성/삭제로 나눈다 — 삭제된 항목도 "이미 알고 있는 항목"이어야
     * API 가 계속 응답하는 제거된 항목을 신규로 오인하지 않는다.
     */
    private fun loadStoredBrawlers(): StoredBrawlers {
        val (activeBrawlers, deletedBrawlers) = brawlerJpaRepository.findAll().partition { !it.isDeleted }
        val (activeStarPowers, deletedStarPowers) = starPowerJpaRepository.findAll().partition { !it.isDeleted }
        val (activeGadgets, deletedGadgets) = gadgetJpaRepository.findAll().partition { !it.isDeleted }
        val (activeHyperCharges, deletedHyperCharges) = hyperChargeJpaRepository.findAll().partition { !it.isDeleted }
        val (activeGears, deletedGears) = brawlerGearJpaRepository.findAll().partition { !it.isDeleted }

        return StoredBrawlers(
            brawlerIds = activeBrawlers.map { it.brawlStarsId }.toSet(),
            itemIds =
                toItemIds(
                    mapOf(
                        BrawlerItemType.STAR_POWER to activeStarPowers.groupBy({ it.brawlerBrawlStarsId }) { it.brawlStarsId },
                        BrawlerItemType.GADGET to activeGadgets.groupBy({ it.brawlerBrawlStarsId }) { it.brawlStarsId },
                        BrawlerItemType.HYPER_CHARGE to activeHyperCharges.groupBy({ it.brawlerBrawlStarsId }) { it.brawlStarsId },
                        BrawlerItemType.GEAR to activeGears.groupBy({ it.brawlerBrawlStarsId }) { it.gearBrawlStarsId },
                    ),
                ),
            deletedBrawlerIds = deletedBrawlers.map { it.brawlStarsId }.toSet(),
            deletedItemIds =
                toItemIds(
                    mapOf(
                        BrawlerItemType.STAR_POWER to deletedStarPowers.groupBy({ it.brawlerBrawlStarsId }) { it.brawlStarsId },
                        BrawlerItemType.GADGET to deletedGadgets.groupBy({ it.brawlerBrawlStarsId }) { it.brawlStarsId },
                        BrawlerItemType.HYPER_CHARGE to deletedHyperCharges.groupBy({ it.brawlerBrawlStarsId }) { it.brawlStarsId },
                        BrawlerItemType.GEAR to deletedGears.groupBy({ it.brawlerBrawlStarsId }) { it.gearBrawlStarsId },
                    ),
                ),
        )
    }

    private fun toItemIds(itemIdsByType: Map<BrawlerItemType, Map<Long, List<Long>>>): Map<Long, Map<BrawlerItemType, Set<Long>>> =
        itemIdsByType
            .flatMap { (itemType, idsByBrawler) ->
                idsByBrawler.map { (brawlerId, ids) -> Triple(brawlerId, itemType, ids.toSet()) }
            }.groupBy({ it.first }) { it.second to it.third }
            .mapValues { (_, typeToIds) -> typeToIds.toMap() }

    private fun alertAddedBrawlers(
        addedBrawlers: List<BrawlerChange.BrawlerAdded>,
        apiBrawlersById: Map<Long, BrawlerSnapshot>,
    ) {
        if (addedBrawlers.isEmpty()) return
        val content =
            addedBrawlers.joinToString("\n") { added ->
                jsonMapper.writeValueAsString(apiBrawlersById.getValue(added.brawlerId).toAlertBody())
            }
        alertManager.alert(
            AlertCommand
                .builder()
                .title("[$JOB_NAME] 새로운 브롤러 발견")
                .content(content)
                .build(),
        )
    }

    /** 저장된 값으로 만든 알림 본문. 브롤러의 id·name 과 항목 유형별 id·name 목록이다. */
    private fun BrawlerSnapshot.toAlertBody(): Map<String, Any> =
        linkedMapOf(
            "id" to id,
            "name" to name,
            "starPowers" to items[BrawlerItemType.STAR_POWER].toBody(),
            "gadgets" to items[BrawlerItemType.GADGET].toBody(),
            "hyperCharges" to items[BrawlerItemType.HYPER_CHARGE].toBody(),
            "gears" to items[BrawlerItemType.GEAR].toBody(),
        )

    private fun Set<BrawlerItemRef>?.toBody(): List<Map<String, Any>> =
        orEmpty().sortedBy { it.id }.map { mapOf("id" to it.id, "name" to it.name) }

    private fun alertRemovedBrawlers(removedBrawlers: List<BrawlerChange.BrawlerRemoved>) {
        if (removedBrawlers.isEmpty()) return
        val content = removedBrawlers.joinToString("\n") { "brawlStarsId=${it.brawlerId}" }
        alertManager.alert(
            AlertCommand
                .builder()
                .title("[$JOB_NAME] 브롤러 삭제 감지")
                .content(content)
                .build(),
        )
    }

    private fun alertItemChanges(itemChanges: List<BrawlerChange>) {
        if (itemChanges.isEmpty()) return
        val content =
            itemChanges.joinToString("\n") { change ->
                when (change) {
                    is BrawlerChange.ItemAdded ->
                        "${change.brawlerName}(${change.brawlerId}) ${change.itemType.label} 추가 " +
                            "${change.itemName}(brawlStarsId=${change.itemId})"
                    is BrawlerChange.ItemRemoved ->
                        "${change.brawlerName}(${change.brawlerId}) ${change.itemType.label} 제거 " +
                            "brawlStarsId=${change.itemId}"
                    is BrawlerChange.BrawlerAdded, is BrawlerChange.BrawlerRemoved ->
                        error("브롤러 단위 변경은 항목 변경 알림 대상이 아닙니다: $change")
                }
            }
        alertManager.alert(
            AlertCommand
                .builder()
                .title("[$JOB_NAME] 브롤러 변경 감지")
                .content(content)
                .build(),
        )
    }

    companion object {
        private const val JOB_NAME = OperationJobNames.BRAWLER_SYNC_JOB
        private val jsonMapper = JsonMapper.builder().build()
    }
}
