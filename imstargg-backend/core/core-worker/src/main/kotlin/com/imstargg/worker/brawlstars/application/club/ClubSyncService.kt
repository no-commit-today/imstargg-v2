package com.imstargg.worker.brawlstars.application.club

import com.imstargg.worker.brawlstars.domain.ClubSyncResult
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailure
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailureClassifier
import com.imstargg.worker.brawlstars.implement.club.ClubDeleter
import com.imstargg.worker.brawlstars.implement.club.ClubSyncer
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Service
import org.springframework.web.client.RestClientException

private val log = KotlinLogging.logger {}

@Service
class ClubSyncService(
    private val clubSyncer: ClubSyncer,
    private val clubDeleter: ClubDeleter,
    private val brawlStarsApiFailureClassifier: BrawlStarsApiFailureClassifier,
) {
    /**
     * 클럽을 공식 API 와 맞춘다. 클럽이 404 면 삭제로 표시하고, 503 이면 점검이 등록된 채로 돌아온다.
     * 그 밖의 예외는 그대로 올린다. 삭제 표시는 부르는 쪽의 트랜잭션과 따로 커밋된다.
     */
    fun sync(tag: String): ClubSyncResult =
        try {
            clubSyncer.sync(tag)
            ClubSyncResult.Synced
        } catch (ex: RestClientException) {
            when (brawlStarsApiFailureClassifier.classify(ex)) {
                is BrawlStarsApiFailure.NotFound -> {
                    clubDeleter.markDeleted(tag)
                    ClubSyncResult.NotFound
                }
                is BrawlStarsApiFailure.UnderMaintenance -> {
                    log.warn(ex) { "[클럽 갱신] ServiceUnavailable tag=$tag" }
                    ClubSyncResult.UnderMaintenance
                }
                else -> throw ex
            }
        }
}
