package com.imstargg.batch.brawlstars.implement.task

import com.imstargg.batch.brawlstars.implement.BrawlStarsJobNames
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.infrastructure.db.core.brawlstars.event.BrawlStarsApiEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BrawlStarsApiEventModeJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import java.time.Clock

private val log = KotlinLogging.logger {}

/**
 * 공식 API 의 이벤트 모드 목록을 받아 마지막 목록 표를 통째로 바꾼다.
 * 감지(operation)가 이 표를 읽는다.
 */
@Component
class EventModeListCollectTask(
    private val clock: Clock,
    private val brawlStarsClient: BrawlStarsClient,
    private val eventModeRepository: BrawlStarsApiEventModeJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
) {
    /** API 호출은 트랜잭션 밖에서 하고, 빈 응답은 표를 바꾸지 않는다. */
    fun collect() {
        log.info { "[$JOB_NAME] 시작" }
        val now = clock.instant()
        val modes = brawlStarsClient.getGameModes().items
        if (modes.isEmpty()) {
            log.warn { "[$JOB_NAME] 이벤트 모드 목록이 비어 있어 저장하지 않는다" }
            return
        }

        val entities =
            modes
                .distinctBy { it.id }
                .map { BrawlStarsApiEventModeEntity(brawlStarsId = it.id, name = it.name, collectedAt = now) }

        transactionRunner.run { _, _ ->
            eventModeRepository.deleteAllInBatch()
            eventModeRepository.saveAll(entities)
        }
        log.info { "[$JOB_NAME] 완료 - 이벤트 모드 ${entities.size}건 저장" }
    }

    companion object {
        private const val JOB_NAME = BrawlStarsJobNames.BRAWL_STARS_API_LIST_SYNC_JOB
    }
}
