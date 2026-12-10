package com.imstargg.batch.operation.implement.task

import com.imstargg.batch.operation.implement.OperationJobNames
import com.imstargg.batch.support.alert.AlertCommand
import com.imstargg.batch.support.alert.AlertManager
import com.imstargg.infrastructure.db.core.brawlstars.event.BrawlStarsApiEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventModeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BrawlStarsApiEventModeJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

/**
 * brawlstars 가 받아 둔 공식 API 의 마지막 이벤트 모드 목록에서 등록되지 않은 모드를 찾아 알린다.
 * 저장된 목록이 비어 있으면(첫 수집 전, 또는 API 가 빈 목록을 준 날) 감지하지 않는다.
 */
@Component
class BattleEventModeSyncTask(
    private val apiEventModeJpaRepository: BrawlStarsApiEventModeJpaRepository,
    private val battleEventModeJpaRepository: BattleEventModeJpaRepository,
    private val alertManager: AlertManager,
) {
    fun sync() {
        val gameModes = apiEventModeJpaRepository.findAll()
        val collectedAt = gameModes.maxOfOrNull { it.collectedAt }
        log.info { "[$JOB_NAME] 시작 - 저장된 목록 수집 시각=$collectedAt" }
        if (gameModes.isEmpty()) {
            log.warn { "[$JOB_NAME] 저장된 이벤트 모드 목록이 비어 있어 감지하지 않는다" }
            alertEmptyList()
            return
        }
        val existingIds =
            battleEventModeJpaRepository
                .findAll()
                .map { it.brawlStarsId }
                .toSet()

        val newModes = gameModes.filter { it.brawlStarsId !in existingIds }
        alertNewModes(newModes)
        log.info { "[$JOB_NAME] 완료 - 저장된 목록 수집 시각=$collectedAt, 신규 모드: ${newModes.size}건" }
    }

    private fun alertEmptyList() {
        alertManager.alert(
            AlertCommand
                .builder()
                .warn()
                .title("[$JOB_NAME] 저장된 이벤트 모드 목록이 없어 감지를 건너뜀")
                .content(
                    "공식 API 목록 수집(brawlStarsApiListSyncJob, CronJob brawlstars-api-list-sync)이 " +
                        "한 번도 성공하지 못했거나 저장된 목록이 비어 있다. 수집 잡의 실행 이력과 로그를 확인한다.",
                ).build(),
        )
    }

    private fun alertNewModes(newModes: List<BrawlStarsApiEventModeEntity>) {
        if (newModes.isEmpty()) return
        val content = newModes.joinToString("\n") { "id=${it.brawlStarsId}, name=${it.name}" }
        alertManager.alert(
            AlertCommand
                .builder()
                .title("[$JOB_NAME] 새로운 이벤트 모드 발견")
                .content(content)
                .build(),
        )
    }

    companion object {
        private const val JOB_NAME = OperationJobNames.BATTLE_EVENT_MODE_SYNC_JOB
    }
}
