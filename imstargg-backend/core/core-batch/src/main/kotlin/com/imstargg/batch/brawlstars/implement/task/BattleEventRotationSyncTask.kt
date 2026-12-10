package com.imstargg.batch.brawlstars.implement.task

import com.imstargg.batch.brawlstars.implement.BrawlStarsJobNames
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventRotationEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventRotationItemEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import java.time.Clock

private val log = KotlinLogging.logger {}

@Component
class BattleEventRotationSyncTask(
    private val clock: Clock,
    private val brawlStarsClient: BrawlStarsClient,
    private val battleEventRotationJpaRepository: BattleEventRotationJpaRepository,
    private val battleEventRotationItemJpaRepository: BattleEventRotationItemJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
) {
    /**
     * 스텝은 ResourcelessTransactionManager 로 동작(잡 시작~끝 트랜잭션 미사용)하므로, 느린 API
     * 호출은 트랜잭션 밖에 두고 부모(rotation)+자식(items) 저장만 [transactionRunner] 의 짧은
     * 트랜잭션으로 묶어 부분 커밋(고아 부모)을 방지한다.
     */
    fun sync() {
        log.info { "[$JOB_NAME] 시작" }
        val now = clock.instant()
        val rotations = brawlStarsClient.getEventRotation()

        val savedCount =
            transactionRunner.run { _, _ ->
                val rotation =
                    battleEventRotationJpaRepository.save(
                        BattleEventRotationEntity(collectedAt = now),
                    )
                val items =
                    rotations.map {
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

    companion object {
        private const val JOB_NAME = BrawlStarsJobNames.BATTLE_EVENT_ROTATION_SYNC_JOB
    }
}
