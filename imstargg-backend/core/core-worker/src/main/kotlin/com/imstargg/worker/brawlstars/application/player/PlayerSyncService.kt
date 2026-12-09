package com.imstargg.worker.brawlstars.application.player

import com.imstargg.worker.brawlstars.domain.PlayerSyncResult
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailure
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailureClassifier
import com.imstargg.worker.brawlstars.implement.player.PlayerDeleter
import com.imstargg.worker.brawlstars.implement.player.PlayerSyncer
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Service
import org.springframework.web.client.RestClientException

private val log = KotlinLogging.logger {}

@Service
class PlayerSyncService(
    private val playerSyncer: PlayerSyncer,
    private val playerDeleter: PlayerDeleter,
    private val brawlStarsApiFailureClassifier: BrawlStarsApiFailureClassifier,
) {
    /**
     * 플레이어를 공식 API 와 맞춘다. 플레이어가 404 면 삭제로 표시하고, 503 이면 점검이 등록된 채로 돌아온다.
     * 그 밖의 예외는 그대로 올린다. 삭제 표시는 부르는 쪽의 트랜잭션과 따로 커밋된다.
     */
    fun sync(tag: String): PlayerSyncResult =
        try {
            PlayerSyncResult.Synced(playerSyncer.sync(tag))
        } catch (ex: RestClientException) {
            when (brawlStarsApiFailureClassifier.classify(ex)) {
                is BrawlStarsApiFailure.NotFound -> {
                    playerDeleter.markDeleted(tag)
                    PlayerSyncResult.NotFound
                }
                is BrawlStarsApiFailure.UnderMaintenance -> {
                    log.warn(ex) { "[플레이어 갱신] ServiceUnavailable tag=$tag" }
                    PlayerSyncResult.UnderMaintenance
                }
                else -> throw ex
            }
        }
}
