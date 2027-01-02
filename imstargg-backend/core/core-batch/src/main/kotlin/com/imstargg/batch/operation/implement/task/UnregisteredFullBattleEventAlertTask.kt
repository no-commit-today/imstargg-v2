package com.imstargg.batch.operation.implement.task

import com.imstargg.batch.operation.implement.OperationJobNames
import com.imstargg.batch.support.alert.AlertCommand
import com.imstargg.batch.support.alert.AlertManager
import com.imstargg.core.enums.BattleType
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionFullBattleEvent
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionFullBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationJpaRepository
import com.imstargg.support.datetime.KOREA_ZONE
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import java.time.LocalDate

private val log = KotlinLogging.logger {}

/**
 * 그날 전체 수집 전투에 나온 미등록 이벤트를 다음 날 아침에 알린다.
 *
 * - 공식 API 의 로테이션이 주지 않는 이벤트가 있다(매일 17시에 바뀌는 2대2). 그 모드가 통계 수집 모드도 아니면 앞의
 *   전투 단계와 로테이션 단계([UnregisteredRotationEventAlertTask])가 모두 놓친다. 전체 수집 전투는 모드를 가리지 않는다.
 * - 친선전은 보지 않는다. 플레이어가 고른 맵이라 지금 열려 있지 않은 이벤트가 날마다 나온다. 종류가 없는 전투(보스전)는 본다.
 * - 이벤트 ID 가 0 인 전투는 맵이 없는 전투라 등록할 것이 없다.
 * - 앞 단계가 알린 이벤트는 뺀다. 그날 통계 전투나 로테이션에 나왔으면 앞 단계가 이미 본 것이다.
 * - 전체 수집 전투는 표본이고 늦게 들어오기도 한다. 이 잡이 돌 때까지 저장된 전투가 없는 이벤트는 놓치고, 다음 날에도
 *   열려 있으면 그날 전투로 알린다.
 */
@Component
class UnregisteredFullBattleEventAlertTask(
    private val alertManager: AlertManager,
    private val battleEventJpaRepository: BattleEventJpaRepository,
    private val battleEventRotationJpaRepository: BattleEventRotationJpaRepository,
    private val battleEventRotationItemJpaRepository: BattleEventRotationItemJpaRepository,
    private val collectionFullBattleJpaRepository: CollectionFullBattleJpaRepository,
    private val collectionRankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val collectionResultBattleJpaRepository: CollectionResultBattleJpaRepository,
) {
    /**
     * @param date 전투가 있었던 KST 날짜
     */
    fun alert(date: LocalDate) {
        log.info { "[$JOB_NAME] 전체 수집 전투 기반 미등록 이벤트 감지 시작 date=$date" }
        val events =
            collectionFullBattleJpaRepository
                .findDistinctEvents(battleDate = date, excludedType = BattleType.FRIENDLY.code)
                .filter { it.eventBrawlStarsId != NO_EVENT_ID }
                .distinctBy { it.eventBrawlStarsId }

        val registeredIds =
            battleEventJpaRepository
                .findAllByBrawlStarsIdIn(events.map { it.eventBrawlStarsId })
                .map { it.brawlStarsId }
                .toSet()
        val rotationEventIds = findRotationEventIds(date)

        val unregisteredEvents =
            events
                .filter { it.eventBrawlStarsId !in registeredIds }
                .filter { it.eventBrawlStarsId !in rotationEventIds }
                .filterNot { appearedInStatsBattle(date, it.eventBrawlStarsId) }

        unregisteredEvents.forEach { alertUnregisteredEvent(it) }
        log.info { "[$JOB_NAME] 전체 수집 전투 기반 미등록 이벤트 감지 완료 date=$date, 알림=${unregisteredEvents.size}건" }
    }

    private fun findRotationEventIds(date: LocalDate): Set<Long> {
        val rotations =
            battleEventRotationJpaRepository.findAllByCollectedAtGreaterThanEqualAndCollectedAtLessThan(
                start = date.atStartOfDay(KOREA_ZONE).toInstant(),
                end = date.plusDays(1).atStartOfDay(KOREA_ZONE).toInstant(),
            )
        return battleEventRotationItemJpaRepository
            .findAllByBattleEventRotationIn(rotations)
            .map { it.eventBrawlStarsId }
            .toSet()
    }

    private fun appearedInStatsBattle(
        date: LocalDate,
        eventBrawlStarsId: Long,
    ): Boolean =
        collectionRankBattleJpaRepository.existsByBattleDateAndEventBrawlStarsId(date, eventBrawlStarsId) ||
            collectionResultBattleJpaRepository.existsByBattleDateAndEventBrawlStarsId(date, eventBrawlStarsId)

    private fun alertUnregisteredEvent(event: CollectionFullBattleEvent) {
        log.warn {
            "[$JOB_NAME] 미등록 배틀 이벤트 eventBrawlStarsId=${event.eventBrawlStarsId}, " +
                "modeBrawlStarsId=${event.eventModeBrawlStarsId}, map=${event.eventMap}"
        }
        alertManager.alert(
            AlertCommand
                .builder()
                .warn()
                .title("[$JOB_NAME] 미등록 배틀 이벤트 감지")
                .content(
                    """
                    eventBrawlStarsId=${event.eventBrawlStarsId},
                    modeBrawlStarsId=${event.eventModeBrawlStarsId},
                    map=${event.eventMap}
                    """.trimIndent(),
                ).build(),
        )
    }

    companion object {
        private const val JOB_NAME = OperationJobNames.BATTLE_EVENT_REGISTRATION_ALERT_JOB
        private const val NO_EVENT_ID = 0L
    }
}
