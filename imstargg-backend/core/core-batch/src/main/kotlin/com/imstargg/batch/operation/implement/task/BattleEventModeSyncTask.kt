package com.imstargg.batch.operation.implement.task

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
        log.info { "[$JOB_NAME] 시작" }
        val gameModes = apiEventModeJpaRepository.findAll()
        if (gameModes.isEmpty()) {
            log.warn { "[$JOB_NAME] 저장된 이벤트 모드 목록이 비어 있어 감지하지 않는다" }
            return
        }
        val existingIds =
            battleEventModeJpaRepository
                .findAll()
                .map { it.brawlStarsId }
                .toSet()

        val newModes = gameModes.filter { it.brawlStarsId !in existingIds }
        alertNewModes(newModes)
        log.info { "[$JOB_NAME] 완료 - 신규 모드: ${newModes.size}건" }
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
        private const val JOB_NAME = "battleEventModeSyncJob"
    }
}
