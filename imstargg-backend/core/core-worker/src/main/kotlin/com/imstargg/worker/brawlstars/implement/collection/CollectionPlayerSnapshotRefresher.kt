package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotCandidate
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotRefreshResult
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotWrite
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailure
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailureClassifier
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import java.time.Clock

private val log = KotlinLogging.logger {}

/**
 * 후보 하나의 프로필을 공식 API 에서 받아 스냅샷 줄을 쓴다. 예외를 던지지 않고 결과로 돌려준다.
 * 쓰다 실패해도 그 자리에서 다시 쓰지 않는다 — 뒤에 다시 뽑힐 때 받는다.
 */
@Component
class CollectionPlayerSnapshotRefresher(
    private val brawlStarsClient: BrawlStarsClient,
    private val failureClassifier: BrawlStarsApiFailureClassifier,
    private val writer: CollectionPlayerSnapshotWriter,
    private val clock: Clock,
) {
    fun refresh(candidate: CollectionPlayerSnapshotCandidate): CollectionPlayerSnapshotRefreshResult {
        val tag = candidate.brawlStarsTag
        val receivedAt = clock.instant()
        val response =
            try {
                brawlStarsClient.getPlayerInformation(tag)
            } catch (ex: Exception) {
                return when (val failure = failureClassifier.classify(ex)) {
                    is BrawlStarsApiFailure.NotFound ->
                        write(tag) { writer.writeNotFound(candidate.collectionPlayerId, receivedAt) }
                            ?.let { CollectionPlayerSnapshotRefreshResult.NotFound(it) }
                            ?: CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = true)
                    is BrawlStarsApiFailure.UnderMaintenance -> CollectionPlayerSnapshotRefreshResult.UnderMaintenance
                    is BrawlStarsApiFailure.ResponseError,
                    is BrawlStarsApiFailure.CommunicationError,
                    null,
                    -> {
                        log.warn(ex) { "[플레이어 스냅샷 수집] 받기 실패 tag=$tag" }
                        CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = false)
                    }
                }
            }
        return write(tag) { writer.writeFound(candidate.collectionPlayerId, response, receivedAt) }
            ?.let { CollectionPlayerSnapshotRefreshResult.Fetched(it) }
            ?: CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = true)
    }

    private fun write(
        tag: String,
        block: () -> CollectionPlayerSnapshotWrite,
    ): CollectionPlayerSnapshotWrite? =
        try {
            block()
        } catch (ex: Exception) {
            log.warn(ex) { "[플레이어 스냅샷 수집] 쓰기 실패 tag=$tag" }
            null
        }
}
