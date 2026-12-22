package com.imstargg.worker.brawlstars.application.collection

import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerCandidateRate
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotCandidate
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotCandidates
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotRefreshResult
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotRefreshTally
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotRefreshTallySnapshot
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerSnapshotCandidateReader
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerSnapshotRefreshScheduleProperties
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerSnapshotRefresher
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceChecker
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.stereotype.Service
import java.time.Clock
import java.util.Locale
import java.util.concurrent.Executor
import java.util.concurrent.Executors
import java.util.concurrent.Semaphore
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.ceil

private val log = KotlinLogging.logger {}

/**
 * 수집 대상 플레이어 풀에서 계정을 골라 스냅샷을 새로 받는다(순회). 표시와 상태는 가리지 않는다.
 *
 * 고르는 ID 의 수는 고른 ID 가운데 줄이 있던 몫([candidateRate])에 맞춘다 — 줄이 없는 ID 가 늘어도 쓸 수 있는 후보가
 * 평소의 수(ID `playerCount × candidateMultiplier` 개에 [CANDIDATE_BASELINE_RATE] 를 곱한 수)로 남게 한다.
 *
 * 틱은 일을 [executor] 에 넘기고 바로 돌아온다 — 스케줄 스레드는 전투 수집과 함께 쓰므로 거기서 DB · API 를 부르지 않는다.
 * 앞 틱의 일이 아직 돌고 있으면 그 틱은 새로 고르지 않고 넘긴다. 실패한 계정을 들고 있거나 다시 받지 않는다 —
 * 그 계정의 스냅샷은 오래된 채로 남아 뒤에 후보에 들면 받아진다.
 */
@Service
class CollectionPlayerSnapshotRefreshService(
    private val properties: CollectionPlayerSnapshotRefreshScheduleProperties,
    private val candidateReader: CollectionPlayerSnapshotCandidateReader,
    private val refresher: CollectionPlayerSnapshotRefresher,
    private val maintenanceChecker: BrawlStarsApiMaintenanceChecker,
    private val clock: Clock,
    @param:Qualifier("collectionPlayerSnapshotRefreshExecutor") private val executor: Executor,
) {
    private val running = AtomicBoolean(false)
    private val tally = CollectionPlayerSnapshotRefreshTally()
    private val candidateRate = CollectionPlayerCandidateRate(initial = CANDIDATE_BASELINE_RATE)
    private val neededCandidateCount =
        ceil(properties.playerCount * properties.candidateMultiplier * CANDIDATE_BASELINE_RATE).toInt()
    private val maxIdCount = properties.playerCount * properties.candidateMultiplier * MAX_ID_COUNT_MULTIPLIER

    // 일은 한 번에 하나만 돌지만(running), 상한이 틱 구성에 기대지 않도록 서비스 전체가 나눠 쓴다
    private val refreshPermits = Semaphore(properties.concurrency)

    /** 바로 돌아온다. */
    fun refresh() {
        if (!running.compareAndSet(false, true)) {
            tally.recordSkippedTick()
            return
        }
        try {
            executor.execute {
                try {
                    runBatch()
                } catch (ex: Exception) {
                    log.error(ex) { "[플레이어 스냅샷 수집] 틱 처리 실패" }
                } finally {
                    running.set(false)
                }
            }
        } catch (ex: Throwable) {
            // 넘기지 못했으면(끄는 중의 거절 등) 일이 돌지 않으므로 여기서 되돌린다 — 안 그러면 다음 틱이 모두 넘겨진다
            running.set(false)
            throw ex
        }
    }

    /** 모은 수를 한 줄로 남기고 0 으로 되돌린다. DB 를 읽지 않으므로 부른 스레드에서 한다. */
    fun logSummary() {
        val snapshot = tally.drain()
        if (snapshot.isEmpty) return
        log.info { summaryMessage(snapshot) }
    }

    private fun runBatch() {
        if (maintenanceChecker.isUnderMaintenance()) {
            tally.recordMaintenanceTick()
            return
        }
        // 한 틱에 한 번만 읽는다 — 모자라면 모자란 채 고르고, 비율이 다음 틱의 고르는 수를 늘린다
        val read =
            candidateReader.read(
                candidateRate.idCountFor(neededCount = neededCandidateCount, margin = 1.0, cap = maxIdCount),
            )
        val candidates = read.candidates
        candidateRate.record(idCount = read.idCount, targetCount = candidates.size)
        tally.recordCandidates(
            idCount = read.idCount,
            candidateCount = candidates.size,
            unfetchedCount = candidates.count { it.receivedAt == null },
        )
        val picked = CollectionPlayerSnapshotCandidates.pick(candidates, properties.playerCount)
        if (picked.isEmpty()) return
        refreshAll(picked)
    }

    /**
     * 고른 것마다 가상 스레드에서 새로 받고 모두 끝날 때까지 기다린다. 함께 도는 수는 [CollectionPlayerSnapshotRefreshScheduleProperties.concurrency]
     * 까지다. 전체 제한 시간은 두지 않는다 — 건별 read-timeout 과 레이트리밋 대기가 상한이고, 그동안의 틱은 넘겨져 요약의 skippedTicks 로 보인다.
     *
     * 하나라도 점검(503)을 받으면 이 틱을 멈춘다 — 아직 시작하지 않은 것은 부르지도 세지도 않고, 이미 돌던 것은 끝까지 센다.
     * 점검은 분류기가 등록했으므로 다음 틱부터는 사전 확인이 막는다.
     */
    private fun refreshAll(picked: List<CollectionPlayerSnapshotCandidate>) {
        val maintenanceHit = AtomicBoolean(false)
        Executors.newThreadPerTaskExecutor(Thread.ofVirtual().name("collection-player-snapshot-", 0).factory()).use { refreshExecutor ->
            picked.forEach { candidate ->
                refreshExecutor.execute {
                    // 확인과 표시를 모두 허가 안에서 한다 — 허가를 돌려준 뒤 표시하면 기다리던 다음 것이 표시 전에 들어온다
                    val result =
                        withRefreshPermit {
                            if (maintenanceHit.get()) {
                                null
                            } else {
                                refreshOne(candidate).also {
                                    if (it is CollectionPlayerSnapshotRefreshResult.UnderMaintenance) maintenanceHit.set(true)
                                }
                            }
                        } ?: return@execute
                    tally.record(result, clock.instant())
                }
            }
        }
    }

    /** [CollectionPlayerSnapshotRefresher.refresh] 는 던지지 않지만, 던지더라도 다른 후보의 수를 잃지 않도록 실패로 센다. */
    private fun refreshOne(candidate: CollectionPlayerSnapshotCandidate): CollectionPlayerSnapshotRefreshResult =
        try {
            refresher.refresh(candidate)
        } catch (ex: Exception) {
            log.error(ex) { "[플레이어 스냅샷 수집] 새로 받기 실패 tag=${candidate.brawlStarsTag}" }
            CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = false)
        }

    private inline fun <T> withRefreshPermit(block: () -> T): T {
        refreshPermits.acquire()
        return try {
            block()
        } finally {
            refreshPermits.release()
        }
    }

    private fun summaryMessage(snapshot: CollectionPlayerSnapshotRefreshTallySnapshot): String {
        val unfetchedShare =
            if (snapshot.candidates == 0L) {
                "-"
            } else {
                "%.2f".format(Locale.ROOT, snapshot.unfetchedCandidates.toDouble() / snapshot.candidates)
            }
        return "[플레이어 스냅샷 수집] 요약" +
            " fetched=${snapshot.fetched}" +
            " notFound=${snapshot.notFound}" +
            " underMaintenance=${snapshot.underMaintenance}" +
            " failed=${snapshot.failed}" +
            " writeFailed=${snapshot.writeFailed}" +
            " inserted=${snapshot.inserted}" +
            " updated=${snapshot.updated}" +
            " rewrittenWithin7Days=${snapshot.rewrittenWithin7Days}" +
            " candidateIds=${snapshot.candidateIds}" +
            " candidates=${snapshot.candidates}" +
            " unfetchedCandidates=${snapshot.unfetchedCandidates}" +
            " unfetchedShare=$unfetchedShare" +
            " skippedTicks=${snapshot.skippedTicks}" +
            " maintenanceTicks=${snapshot.maintenanceTicks}"
    }

    private companion object {
        /** 2026-12-13 의 풀에서 고른 ID 가운데 줄이 있던 몫(줄 1,227.8만 / 최대 ID 1,411.9만). 비율의 처음 값이기도 하다. */
        const val CANDIDATE_BASELINE_RATE = 0.87

        /** 한 틱에 고르는 ID 는 `playerCount × candidateMultiplier` 의 이 배수를 넘지 않는다. */
        const val MAX_ID_COUNT_MULTIPLIER = 10
    }
}
