package com.imstargg.core.batch.job.operation.task

import com.imstargg.core.batch.domain.operation.BattleEventRotationAlertWindow
import com.imstargg.core.batch.job.operation.BattleEventRotationAlertJobConfig
import com.imstargg.core.batch.support.alert.AlertCommand
import com.imstargg.core.batch.support.alert.AlertManager
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventRotationItemEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

/**
 * 로테이션에 처음 나온 미등록 이벤트를 매시 알린다.
 *
 * - 로테이션 저장 잡(`battleEventRotationSyncJob`)은 매시 로테이션 전체를 새 수집분으로 저장한다. 그래서 "최근에 저장된
 *   항목"만 보면 로테이션에 머무는 동안 매시 같은 이벤트를 알리게 된다. 대신 수집분마다 바로 앞 수집분과 견주어 새로
 *   나온 이벤트만 본다. 로테이션에서 빠졌다가 다시 나온 미등록 이벤트는 다시 알린다.
 * - 처리할 수집분은 실행 인자 `window` 의 구간([BattleEventRotationAlertWindow])으로 정한다. "가장 최근 두 수집분"으로
 *   정하면 저장 잡이 한 시간 실패했을 때 같은 두 수집분을 다시 견줘 같은 알림이 또 나간다.
 * - 알림을 보냈는지는 남기지 않는다. 이 잡이 실패한 시각, 전송 실패, 배포 전부터 로테이션에 있던 이벤트는 여기서 놓치고,
 *   다음 날 `battleEventRegistrationAlertJob` 이 아직 미등록이면 다시 알린다.
 *
 * 스텝이 트랜잭션 없이 돌므로 항목의 LAZY `battleEventRotation` 은 따라가지 않는다. 항목은 수집분마다 따로 읽는다.
 */
@Component
class BattleEventRotationAlertTask(
    private val alertManager: AlertManager,
    private val battleEventJpaRepository: BattleEventJpaRepository,
    private val battleEventRotationJpaRepository: BattleEventRotationJpaRepository,
    private val battleEventRotationItemJpaRepository: BattleEventRotationItemJpaRepository,
) {
    fun alert(window: Long) {
        val range = BattleEventRotationAlertWindow.of(window)
        log.info { "[$JOB_NAME] 로테이션 첫 등장 미등록 이벤트 감지 시작 window=$window, ${range.start} ~ ${range.end}" }
        val rotations =
            battleEventRotationJpaRepository
                .findAllByCollectedAtGreaterThanEqualAndCollectedAtLessThan(start = range.start, end = range.end)
                .sortedBy { it.collectedAt }
        if (rotations.isEmpty()) {
            log.info { "[$JOB_NAME] 로테이션 첫 등장 미등록 이벤트 감지 완료 - 구간에 수집분 없음 window=$window" }
            return
        }

        val appearedItems = linkedMapOf<Long, BattleEventRotationItemEntity>()
        for (rotation in rotations) {
            val previous = battleEventRotationJpaRepository.findTopByCollectedAtLessThanOrderByCollectedAtDesc(rotation.collectedAt)
            if (previous == null) {
                log.info { "[$JOB_NAME] 앞 수집분이 없어 견주지 않는다 collectedAt=${rotation.collectedAt}" }
                continue
            }
            val previousEventIds =
                battleEventRotationItemJpaRepository
                    .findAllByBattleEventRotation(previous)
                    .map { it.eventBrawlStarsId }
                    .toSet()
            battleEventRotationItemJpaRepository
                .findAllByBattleEventRotation(rotation)
                .filter { it.eventBrawlStarsId !in previousEventIds }
                .forEach { appearedItems.putIfAbsent(it.eventBrawlStarsId, it) }
        }

        val registeredIds =
            battleEventJpaRepository
                .findAllByBrawlStarsIdIn(appearedItems.keys)
                .map { it.brawlStarsId }
                .toSet()
        val unregisteredItems = appearedItems.values.filter { it.eventBrawlStarsId !in registeredIds }

        unregisteredItems.forEach { alertUnregisteredEvent(it) }
        log.info { "[$JOB_NAME] 로테이션 첫 등장 미등록 이벤트 감지 완료 window=$window, 알림=${unregisteredItems.size}건" }
    }

    private fun alertUnregisteredEvent(item: BattleEventRotationItemEntity) {
        log.warn {
            "[$JOB_NAME] 로테이션 첫 등장 미등록 배틀 이벤트 eventBrawlStarsId=${item.eventBrawlStarsId}, " +
                "modeBrawlStarsId=${item.eventModeBrawlStarsId}, map=${item.eventMapName}"
        }
        alertManager.alert(
            AlertCommand
                .builder()
                .warn()
                .title("[$JOB_NAME] 미등록 배틀 이벤트 첫 등장")
                .content(
                    """
                    eventBrawlStarsId=${item.eventBrawlStarsId},
                    modeBrawlStarsId=${item.eventModeBrawlStarsId},
                    map=${item.eventMapName}
                    """.trimIndent(),
                ).build(),
        )
    }

    companion object {
        private const val JOB_NAME = BattleEventRotationAlertJobConfig.JOB_NAME
    }
}
