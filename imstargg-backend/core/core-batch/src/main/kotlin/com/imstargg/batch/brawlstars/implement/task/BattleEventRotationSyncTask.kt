package com.imstargg.batch.brawlstars.implement.task

import com.imstargg.batch.brawlstars.implement.BrawlStarsJobNames
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.ScheduledEventResponse
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventRotationEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventRotationItemEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Component
import java.time.Clock
import java.time.Instant

private val log = KotlinLogging.logger {}

/**
 * 공식 API 의 로테이션을 받아 새 수집분으로 저장한다.
 *
 * 이벤트가 바뀐 뒤에도 공식 API 는 10분 가까이 바뀌기 전 목록을 준다(2026-12 까지의 수집 이력: 바뀌는 시각에서 1분 안에
 * 받은 것의 94%, 3분대의 약 70% 가 앞 목록이었고, 가장 늦은 것은 9분 15초였다). 그대로 저장하면 다음 정각까지 끝난
 * 이벤트가 화면에 남는다. 그래서 끝난 이벤트가 섞여 있으면 저장하지 않고 쉬었다가 다시 받는다. 그동안 화면에는 앞
 * 수집분이 보인다. [MAX_ATTEMPT_COUNT] 번까지 그대로면 마지막으로 받은 목록을 저장하고 끝낸다.
 */
@Component
class BattleEventRotationSyncTask(
    private val clock: Clock,
    private val brawlStarsClient: BrawlStarsClient,
    private val battleEventRotationJpaRepository: BattleEventRotationJpaRepository,
    private val battleEventRotationItemJpaRepository: BattleEventRotationItemJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
    @Value("\${app.battle-event-rotation-sync.request-interval-millis:30000}")
    private val requestIntervalMillis: Long,
) {
    /**
     * 스텝은 ResourcelessTransactionManager 로 동작(잡 시작~끝 트랜잭션 미사용)하므로, 느린 API
     * 호출은 트랜잭션 밖에 두고 부모(rotation)+자식(items) 저장만 [transactionRunner] 의 짧은
     * 트랜잭션으로 묶어 부분 커밋(고아 부모)을 방지한다.
     */
    fun sync() {
        log.info { "[$JOB_NAME] 시작" }
        val (collectedAt, scheduledEvents) = fetchRotation()

        val savedCount =
            transactionRunner.run { _, _ ->
                val rotation =
                    battleEventRotationJpaRepository.save(
                        BattleEventRotationEntity(collectedAt = collectedAt),
                    )
                val items =
                    scheduledEvents.map {
                        BattleEventRotationItemEntity(
                            battleEventRotation = rotation,
                            eventBrawlStarsId = it.event.id,
                            eventModeName = it.event.mode,
                            eventModeBrawlStarsId = it.event.modeId.toLong(),
                            eventMapName = it.event.map,
                            modifiers = it.event.modifiers ?: emptyList(),
                            slotId = it.slotId,
                            startTime = it.startTime.toInstant(),
                            endTime = it.endTime.toInstant(),
                        )
                    }
                battleEventRotationItemJpaRepository.saveAll(items)
                items.size
            }
        log.info { "[$JOB_NAME] 완료 - 로테이션 슬롯 ${savedCount}건 저장" }
    }

    private fun fetchRotation(): Pair<Instant, List<ScheduledEventResponse>> {
        var attemptCount = 1
        while (true) {
            val requestedAt = clock.instant()
            val scheduledEvents = brawlStarsClient.getEventRotation()
            val endedCount = scheduledEvents.count { !it.endTime.toInstant().isAfter(requestedAt) }
            if (endedCount == 0) return requestedAt to scheduledEvents
            if (attemptCount == MAX_ATTEMPT_COUNT) {
                log.warn { "[$JOB_NAME] ${attemptCount}번 받아도 끝난 이벤트 ${endedCount}건이 남아 있어 그대로 저장한다" }
                return requestedAt to scheduledEvents
            }

            log.info { "[$JOB_NAME] 끝난 이벤트 ${endedCount}건이 섞여 있어 다시 받는다 - 지금까지 ${attemptCount}번" }
            if (requestIntervalMillis > 0) Thread.sleep(requestIntervalMillis)
            attemptCount++
        }
    }

    companion object {
        private const val JOB_NAME = BrawlStarsJobNames.BATTLE_EVENT_ROTATION_SYNC_JOB

        /** 기본 간격 30초로 15분까지 기다린다. 공식 API 가 앞 목록을 주는 시간(10분 가까이)보다 길게 둔다. */
        private const val MAX_ATTEMPT_COUNT = 31
    }
}
