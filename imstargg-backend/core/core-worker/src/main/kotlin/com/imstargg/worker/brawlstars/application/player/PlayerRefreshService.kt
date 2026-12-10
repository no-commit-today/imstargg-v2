package com.imstargg.worker.brawlstars.application.player

import com.imstargg.core.enums.PlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailure
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailureClassifier
import com.imstargg.worker.brawlstars.implement.PlayerRefreshScheduleProperties
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceChecker
import com.imstargg.worker.brawlstars.implement.player.PlayerDeleter
import com.imstargg.worker.brawlstars.implement.player.PlayerSyncer
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Service
import kotlin.random.Random

private val log = KotlinLogging.logger {}

@Service
class PlayerRefreshService(
    private val properties: PlayerRefreshScheduleProperties,
    private val playerRepository: PlayerJpaRepository,
    private val playerSyncer: PlayerSyncer,
    private val playerDeleter: PlayerDeleter,
    private val brawlStarsApiMaintenanceChecker: BrawlStarsApiMaintenanceChecker,
    private val brawlStarsApiFailureClassifier: BrawlStarsApiFailureClassifier,
    private val random: Random,
) {
    fun refresh() {
        if (brawlStarsApiMaintenanceChecker.isUnderMaintenance()) {
            log.info { "[플레이어 새로고침] API 점검 중으로 건너뜀" }
            return
        }

        val players = findRandomPlayers()
        log.debug { "[플레이어 새로고침] ${players.size}명 플레이어 처리 시작: ${players.map { it.brawlStarsTag }}" }

        for (player in players) {
            val tag = player.brawlStarsTag
            try {
                playerSyncer.syncProfile(tag)
            } catch (ex: Exception) {
                when (val failure = brawlStarsApiFailureClassifier.classify(ex)) {
                    is BrawlStarsApiFailure.NotFound -> {
                        log.warn { "[플레이어 새로고침] 플레이어 삭제됨 tag=$tag" }
                        playerDeleter.markDeleted(tag)
                    }
                    is BrawlStarsApiFailure.UnderMaintenance -> {
                        log.warn(ex) { "[플레이어 새로고침] API 점검 중 감지 tag=$tag" }
                        break
                    }
                    is BrawlStarsApiFailure.ResponseError ->
                        log.warn(ex) { "[플레이어 새로고침] API 오류 status=${failure.exception.statusCode.value()} tag=$tag" }
                    is BrawlStarsApiFailure.CommunicationError -> log.warn(ex) { "[플레이어 새로고침] API 통신 실패 tag=$tag" }
                    null -> log.error(ex) { "[플레이어 새로고침] 처리 실패 tag=$tag" }
                }
            }
        }

        log.debug { "[플레이어 새로고침] 처리 완료" }
    }

    /**
     * 플레이어마다 무작위 ID 를 따로 뽑는다. 한 ID 에서 연속 N명을 읽으면 빈 ID 구간 바로 뒤와 최대 ID 근처의
     * 플레이어가 훨씬 자주 뽑힌다. 뽑은 ID 에 ACTIVE 플레이어가 없으면 그 뒤의 첫 ACTIVE 플레이어를 고르므로,
     * 빈 구간 바로 뒤 플레이어가 조금 더 자주 뽑히는 치우침은 남는다.
     */
    private fun findRandomPlayers(): List<PlayerEntity> {
        val maxId = playerRepository.findTopByStatusOrderByIdDesc(PlayerStatus.ACTIVE)?.id ?: return emptyList()
        return List(properties.playerCount) {
            playerRepository.findFirstByStatusAndIdGreaterThanEqualOrderByIdAsc(
                status = PlayerStatus.ACTIVE,
                id = random.nextLong(1, maxId + 1),
            )
        }.filterNotNull()
            .distinctBy { it.id }
    }
}
