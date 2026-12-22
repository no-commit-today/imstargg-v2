package com.imstargg.worker.brawlstars.domain.collection

import java.time.Duration
import java.time.Instant
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock

/**
 * 스냅샷 순회의 수를 요약 로그 사이에 모은다. 스레드에 안전하다.
 *
 * 수 하나하나를 따로 원자적으로 두면 [drain] 이 읽는 사이에 든 기록이 수마다 다른 요약으로 갈라질 수 있어
 * (예: 후보는 이번 요약, 아직 받지 않은 후보는 다음 요약) 잠금 하나로 묶는다.
 */
class CollectionPlayerSnapshotRefreshTally {
    private val lock = ReentrantLock()

    private var fetched = 0L
    private var notFound = 0L
    private var underMaintenance = 0L
    private var failed = 0L
    private var writeFailed = 0L
    private var inserted = 0L
    private var updated = 0L
    private var rewrittenWithin7Days = 0L
    private var candidateIds = 0L
    private var candidates = 0L
    private var unfetchedCandidates = 0L
    private var skippedTicks = 0L
    private var maintenanceTicks = 0L

    /** 쓰기 실패([CollectionPlayerSnapshotRefreshResult.Failed.writeFailed])는 받기 실패와 따로 센다. */
    fun record(
        result: CollectionPlayerSnapshotRefreshResult,
        now: Instant,
    ) {
        lock.withLock {
            when (result) {
                is CollectionPlayerSnapshotRefreshResult.Fetched -> {
                    fetched++
                    recordWrite(result.write, now)
                }
                is CollectionPlayerSnapshotRefreshResult.NotFound -> {
                    notFound++
                    recordWrite(result.write, now)
                }
                CollectionPlayerSnapshotRefreshResult.UnderMaintenance -> underMaintenance++
                is CollectionPlayerSnapshotRefreshResult.Failed -> if (result.writeFailed) writeFailed++ else failed++
            }
        }
    }

    /** 고른 ID [idCount] 개 가운데 풀에 줄이 있던 [candidateCount] 개가 후보였고, 그 가운데 [unfetchedCount] 개는 아직 받지 않았다. */
    fun recordCandidates(
        idCount: Int,
        candidateCount: Int,
        unfetchedCount: Int,
    ) {
        lock.withLock {
            candidateIds += idCount
            candidates += candidateCount
            unfetchedCandidates += unfetchedCount
        }
    }

    fun recordSkippedTick() {
        lock.withLock { skippedTicks++ }
    }

    fun recordMaintenanceTick() {
        lock.withLock { maintenanceTicks++ }
    }

    /** 모은 수를 읽고 0 으로 되돌린다. */
    fun drain(): CollectionPlayerSnapshotRefreshTallySnapshot =
        lock.withLock {
            val snapshot =
                CollectionPlayerSnapshotRefreshTallySnapshot(
                    fetched = fetched,
                    notFound = notFound,
                    underMaintenance = underMaintenance,
                    failed = failed,
                    writeFailed = writeFailed,
                    inserted = inserted,
                    updated = updated,
                    rewrittenWithin7Days = rewrittenWithin7Days,
                    candidateIds = candidateIds,
                    candidates = candidates,
                    unfetchedCandidates = unfetchedCandidates,
                    skippedTicks = skippedTicks,
                    maintenanceTicks = maintenanceTicks,
                )
            fetched = 0
            notFound = 0
            underMaintenance = 0
            failed = 0
            writeFailed = 0
            inserted = 0
            updated = 0
            rewrittenWithin7Days = 0
            candidateIds = 0
            candidates = 0
            unfetchedCandidates = 0
            skippedTicks = 0
            maintenanceTicks = 0
            snapshot
        }

    /** 잠금 안에서만 부른다. 앞선 받은 시각이 7일 안이면 한 바퀴가 창(7일)보다 짧아졌다는 신호다. */
    private fun recordWrite(
        write: CollectionPlayerSnapshotWrite,
        now: Instant,
    ) {
        if (write.inserted) inserted++ else updated++
        val previousReceivedAt = write.previousReceivedAt
        if (previousReceivedAt != null && previousReceivedAt.isAfter(now.minus(REWRITE_WINDOW))) {
            rewrittenWithin7Days++
        }
    }

    private companion object {
        val REWRITE_WINDOW: Duration = Duration.ofDays(7)
    }
}
