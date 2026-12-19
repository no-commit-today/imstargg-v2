package com.imstargg.batch.brawlstars.implement.task

import com.imstargg.batch.brawlstars.implement.BrawlStarsJobNames
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.BrawlerResponse
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerItemEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerItemType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlStarsApiBrawlerItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlStarsApiBrawlerJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import java.time.Clock
import java.time.Instant

private val log = KotlinLogging.logger {}

/**
 * 공식 API 의 브롤러 목록을 받아 마지막 목록 표(브롤러·하위 항목)를 통째로 바꾼다.
 * 감지(operation)가 이 표를 읽는다.
 */
@Component
class BrawlerListCollectTask(
    private val clock: Clock,
    private val brawlStarsClient: BrawlStarsClient,
    private val brawlerRepository: BrawlStarsApiBrawlerJpaRepository,
    private val itemRepository: BrawlStarsApiBrawlerItemJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
) {
    /**
     * 스텝은 트랜잭션 없이 돌므로 느린 API 호출은 트랜잭션 밖에 두고, 지우고 넣기만 짧은 트랜잭션 하나로 묶어
     * 덜 모인 목록이 남지 않게 한다. 빈 응답은 표를 바꾸지 않는다(감지가 모든 브롤러를 삭제로 알리지 않게).
     */
    fun collect() {
        log.info { "[$JOB_NAME] 시작" }
        val now = clock.instant()
        val brawlers = brawlStarsClient.getBrawlers().items
        if (brawlers.isEmpty()) {
            log.warn { "[$JOB_NAME] 브롤러 목록이 비어 있어 저장하지 않는다" }
            return
        }

        val distinctBrawlers = brawlers.distinctBy { it.id }
        val brawlerEntities =
            distinctBrawlers.map { BrawlStarsApiBrawlerEntity(brawlStarsId = it.id, name = it.name, collectedAt = now) }
        val itemEntities =
            distinctBrawlers
                .flatMap { it.toItems(now) }
                .distinctBy { Triple(it.brawlerBrawlStarsId, it.type, it.brawlStarsId) }

        transactionRunner.run { _, _ ->
            itemRepository.deleteAllInBatch()
            brawlerRepository.deleteAllInBatch()
            brawlerRepository.saveAll(brawlerEntities)
            itemRepository.saveAll(itemEntities)
        }
        log.info { "[$JOB_NAME] 완료 - 브롤러 ${brawlerEntities.size}건, 항목 ${itemEntities.size}건 저장" }
    }

    private fun BrawlerResponse.toItems(collectedAt: Instant): List<BrawlStarsApiBrawlerItemEntity> {
        fun item(
            type: BrawlStarsApiBrawlerItemType,
            id: Long,
            name: String,
        ) = BrawlStarsApiBrawlerItemEntity(
            brawlerBrawlStarsId = this.id,
            type = type,
            brawlStarsId = id,
            name = name,
            collectedAt = collectedAt,
        )
        return starPowers.map { item(type = BrawlStarsApiBrawlerItemType.STAR_POWER, id = it.id, name = it.name) } +
            gadgets.map { item(type = BrawlStarsApiBrawlerItemType.GADGET, id = it.id, name = it.name) } +
            hyperCharges.map { item(type = BrawlStarsApiBrawlerItemType.HYPER_CHARGE, id = it.id, name = it.name) } +
            gears.map { item(type = BrawlStarsApiBrawlerItemType.GEAR, id = it.id, name = it.name) }
    }

    companion object {
        private const val JOB_NAME = BrawlStarsJobNames.BRAWL_STARS_API_LIST_SYNC_JOB
    }
}
