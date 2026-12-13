package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotCandidate
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotRefreshResult
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotWrite
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailure
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailureClassifier
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import org.springframework.web.client.HttpServerErrorException
import java.time.Clock

private val log = KotlinLogging.logger {}

/**
 * 후보 하나의 프로필을 공식 API 에서 받아 스냅샷 줄을 쓴다. 예외를 던지지 않고 결과로 돌려준다.
 * 쓰다 실패해도 그 자리에서 다시 쓰지 않는다 — 뒤에 다시 뽑힐 때 받는다.
 *
 * 받은 시각은 응답(404 포함)이 온 뒤에 잰다 — 호출 전에 재면 제한기 대기(최대 600초)가 받은 시각과 커밋 사이에 끼어,
 * 받은 시각의 지점부터 읽는 쪽이 그만큼 늦게 커밋된 줄을 놓칠 수 있다.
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
        val response =
            try {
                brawlStarsClient.getPlayerInformation(tag)
            } catch (ex: Exception) {
                return when (val failure = classify(ex)) {
                    is BrawlStarsApiFailure.NotFound -> {
                        val receivedAt = clock.instant()
                        write(tag) { writer.writeNotFound(candidate.collectionPlayerId, receivedAt) }
                            ?.let { CollectionPlayerSnapshotRefreshResult.NotFound(it) }
                            ?: CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = true)
                    }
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
        val receivedAt = clock.instant()
        return write(tag) {
            writer.writeFound(
                collectionPlayerId = candidate.collectionPlayerId,
                response = response,
                receivedAt = receivedAt,
            )
        }?.let { CollectionPlayerSnapshotRefreshResult.Fetched(it) }
            ?: CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = true)
    }

    /**
     * 분류기는 503 이면 점검을 등록(DB 쓰기)한 뒤 돌려준다. 그 등록이 던져도 503 은 점검으로 돌려준다 — 그래야 서비스가
     * 이 틱의 남은 후보를 멈춘다. 등록은 다음 503 이 다시 한다.
     */
    private fun classify(ex: Exception): BrawlStarsApiFailure? =
        try {
            failureClassifier.classify(ex)
        } catch (registerEx: Exception) {
            if (ex !is HttpServerErrorException.ServiceUnavailable) throw registerEx
            log.warn(registerEx) { "[플레이어 스냅샷 수집] 점검 등록 실패 — 이 틱은 점검으로 멈춘다" }
            BrawlStarsApiFailure.UnderMaintenance(ex)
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
