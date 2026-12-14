package com.imstargg.worker.brawlstars.domain.collection

import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock

/**
 * 통계 수집의 수를 요약 로그 사이에 모은다. 스레드에 안전하다.
 *
 * 수 하나하나를 따로 원자적으로 두면 [drain] 이 읽는 사이에 든 기록이 수마다 다른 요약으로 갈라질 수 있어
 * (예: 고른 ID 는 이번 요약, 맞은 수는 다음 요약) 잠금 하나로 묶는다.
 *
 * 창은 셈을 만든 때(또는 앞 요약을 되돌린 때)부터다. [drain] 이 그때부터 지금까지의 실제 경과 시간을 함께 준다.
 */
class CollectionBattleAccumulationTally(
    private val clock: Clock,
) {
    private val lock = ReentrantLock()
    private var windowStartedAt: Instant = clock.instant()

    private var ticks = 0L
    private var firstReadShortageTicks = 0L
    private var shortageTicks = 0L
    private var maintenanceTicks = 0L
    private var requests = 0L
    private var notFound = 0L
    private var tooManyRequests = 0L
    private var underMaintenance = 0L
    private var failed = 0L
    private var insertedBattles = 0L
    private var candidateIds = 0L
    private var candidatePlayers = 0L
    private var targetPlayers = 0L
    private var failedTicks = 0L
    private var filterCounts = CollectionBattleFilterCounts.EMPTY

    /**
     * 뽑기를 한 틱 하나를 적는다. 첫 읽기로 차지 않아 다시 읽었으면([readCount] > 1) 따로 세고,
     * 다시 읽고도 모자랐으면([shortage]) 또 따로 센다.
     */
    fun recordTick(
        idCount: Int,
        candidateCount: Int,
        targetCount: Int,
        readCount: Int,
        shortage: Boolean,
    ) {
        lock.withLock {
            ticks++
            if (readCount > 1) firstReadShortageTicks++
            if (shortage) shortageTicks++
            candidateIds += idCount
            candidatePlayers += candidateCount
            targetPlayers += targetCount
        }
    }

    fun recordMaintenanceTick() {
        lock.withLock { maintenanceTicks++ }
    }

    /** 틱 전체가 던졌다(점검 확인 · 뽑기의 DB 오류 등). 세지 않으면 그 구간이 요약에서 사라진다. */
    fun recordFailedTick() {
        lock.withLock { failedTicks++ }
    }

    /**
     * 보낸 요청 하나의 결과를 적는다. [insertedBattleCount] 는 그 요청으로 새로 넣은 전투 수고,
     * [filterCounts] 는 그 요청의 전투에 건 수집 필터의 수다.
     */
    fun recordRequest(
        outcome: Outcome,
        insertedBattleCount: Int = 0,
        filterCounts: CollectionBattleFilterCounts = CollectionBattleFilterCounts.EMPTY,
    ) {
        lock.withLock {
            requests++
            when (outcome) {
                Outcome.SUCCEEDED -> Unit
                Outcome.NOT_FOUND -> notFound++
                Outcome.TOO_MANY_REQUESTS -> tooManyRequests++
                Outcome.UNDER_MAINTENANCE -> underMaintenance++
                Outcome.FAILED -> failed++
            }
            insertedBattles += insertedBattleCount
            this.filterCounts += filterCounts
        }
    }

    /**
     * 모은 수와 창의 경과 시간을 읽고 0 으로 되돌린다. 모은 수가 없으면([CollectionBattleAccumulationTallySnapshot.isEmpty])
     * 창을 되돌리지 않는다 — 요약을 남기지 않은 구간이 다음 요약의 경과 시간에 들게 한다.
     */
    fun drain(): CollectionBattleAccumulationTallySnapshot =
        lock.withLock {
            val now = clock.instant()
            val snapshot =
                CollectionBattleAccumulationTallySnapshot(
                    ticks = ticks,
                    firstReadShortageTicks = firstReadShortageTicks,
                    shortageTicks = shortageTicks,
                    maintenanceTicks = maintenanceTicks,
                    requests = requests,
                    notFound = notFound,
                    tooManyRequests = tooManyRequests,
                    underMaintenance = underMaintenance,
                    failed = failed,
                    insertedBattles = insertedBattles,
                    candidateIds = candidateIds,
                    candidatePlayers = candidatePlayers,
                    targetPlayers = targetPlayers,
                    failedTicks = failedTicks,
                    elapsedMs = Duration.between(windowStartedAt, now).toMillis(),
                    filterCounts = filterCounts,
                )
            if (snapshot.isEmpty) return@withLock snapshot
            windowStartedAt = now
            ticks = 0
            firstReadShortageTicks = 0
            shortageTicks = 0
            maintenanceTicks = 0
            requests = 0
            notFound = 0
            tooManyRequests = 0
            underMaintenance = 0
            failed = 0
            insertedBattles = 0
            candidateIds = 0
            candidatePlayers = 0
            targetPlayers = 0
            failedTicks = 0
            filterCounts = CollectionBattleFilterCounts.EMPTY
            snapshot
        }

    /** 보낸 요청 하나의 결과. */
    enum class Outcome {
        SUCCEEDED,
        NOT_FOUND,
        TOO_MANY_REQUESTS,
        UNDER_MAINTENANCE,
        FAILED,
    }
}
