package com.imstargg.worker.brawlstars.application.collection

import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import com.imstargg.worker.brawlstars.domain.Battle
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleAccumulationTally
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleAccumulationTally.Outcome
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleAccumulationTallySnapshot
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleFilterReason
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerCandidateRate
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailure
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailureClassifier
import com.imstargg.worker.brawlstars.implement.collection.BattleLogReader
import com.imstargg.worker.brawlstars.implement.collection.CollectionBattleAggregator
import com.imstargg.worker.brawlstars.implement.collection.CollectionBattleScheduleProperties
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerStatusUpdater
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerTargetReader
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceChecker
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.client.HttpServerErrorException
import java.time.Clock
import java.util.Locale
import java.util.concurrent.Callable
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import java.util.concurrent.Semaphore

private val log = KotlinLogging.logger {}

// 요약에서 거른 수를 싣는 결과 유형의 차례와 키. null 은 결과 유형을 모르는 전투다
private val FILTERED_RESULT_TYPES =
    listOf(
        BattleEventModeResultType.RANK to "Rank",
        BattleEventModeResultType.RESULT to "Result",
        null to "Unknown",
    )

@Service
class CollectionBattleAccumulationService(
    private val properties: CollectionBattleScheduleProperties,
    private val targetReader: CollectionPlayerTargetReader,
    private val battleLogReader: BattleLogReader,
    private val collectionBattleAggregator: CollectionBattleAggregator,
    private val collectionPlayerStatusUpdater: CollectionPlayerStatusUpdater,
    private val brawlStarsApiMaintenanceChecker: BrawlStarsApiMaintenanceChecker,
    private val brawlStarsApiFailureClassifier: BrawlStarsApiFailureClassifier,
    clock: Clock,
) {
    // 틱이 주기보다 길어 다음 틱과 겹쳐도 상한을 넘지 않도록 틱마다가 아니라 서비스 전체가 나눠 쓴다
    private val requestPermits = Semaphore(properties.concurrency)
    private val candidateRate = CollectionPlayerCandidateRate()
    private val tally = CollectionBattleAccumulationTally(clock)

    /**
     * 한 틱을 돈다. 틱이 던지면(점검 확인 · 뽑기의 DB 오류 등) 실패한 틱으로 세고 오류 로그를 남긴 뒤 삼킨다 — 스케줄러의
     * 머리 없는 오류 로그만 남고 요약에서 그 구간이 사라지지 않게 한다. 잡힌 예외가 인터럽트면 인터럽트 표시를 되살린다.
     * `Error` 는 그대로 던진다.
     */
    fun accumulate() {
        try {
            runTick()
        } catch (ex: Exception) {
            // 잡힌 예외가 인터럽트면 표시를 되살린다 — 삼키면 스케줄러가 끄는 중임을 알 수 없다
            if (ex is InterruptedException) Thread.currentThread().interrupt()
            tally.recordFailedTick()
            log.error(ex) { "[배틀 통계 축적] 틱 처리 실패" }
        }
    }

    private fun runTick() {
        if (brawlStarsApiMaintenanceChecker.isUnderMaintenance()) {
            tally.recordMaintenanceTick()
            log.info { "[배틀 통계 축적] API 점검 중으로 건너뜀" }
            return
        }

        val collectionPlayers = findTargetPlayers()
        if (collectionPlayers.isEmpty()) {
            log.debug { "[배틀 통계 축적] 뽑을 플레이어가 없어 건너뜀" }
            return
        }
        log.debug { "[배틀 통계 축적] ${collectionPlayers.size}명 플레이어 처리 시작: ${collectionPlayers.map { it.brawlStarsTag }}" }

        // 요청은 함께 보내고, 결과는 이 스레드에서 플레이어 순서대로 처리해 집계 DB 쓰기를 순차로 한다
        val results = fetchRecentBattles(collectionPlayers.map { it.brawlStarsTag })
        // 한 틱의 요청이 함께 나가 점검 응답이 여러 개 섞일 수 있다 — 점검 감지 경고는 틱당 한 번만 남기고(등록은 분류가
        // 하며 이미 활성 점검이 있으면 건너뛴다), 남은 플레이어는 중단하지 않고 각자의 결과대로 처리한다(다음 틱부터
        // 사전 확인이 호출을 막는다)
        var maintenanceLogged = false
        for (collectionPlayer in collectionPlayers) {
            val tag = collectionPlayer.brawlStarsTag
            // 플레이어마다 한 번만 센다 — 결과대로 처리를 마친 뒤 세고, 처리 중에 던지면(저장의 재시도 소진 등) 실패로 센다
            try {
                val result = results.getValue(tag)
                val ex = result.exceptionOrNull()
                if (ex == null) {
                    val aggregated = collectionBattleAggregator.aggregate(result.getOrThrow())
                    tally.recordRequest(
                        outcome = Outcome.SUCCEEDED,
                        insertedBattleCount = aggregated.insertedCount,
                        filterCounts = aggregated.filterCounts,
                    )
                    continue
                }
                val outcome =
                    when (val failure = classify(ex)) {
                        // battlelog 404 는 /players 가 살아 있는 계정에서도 온다 — 계정을 지우지 않고 수집 대상에서만 뺀다
                        is BrawlStarsApiFailure.NotFound -> {
                            collectionPlayerStatusUpdater.markBattleLogUnavailable(collectionPlayer.id!!)
                            log.info { "[배틀 통계 축적] battlelog 없음(404) — 수집 제외 tag=$tag" }
                            Outcome.NOT_FOUND
                        }
                        is BrawlStarsApiFailure.UnderMaintenance -> {
                            if (!maintenanceLogged) {
                                maintenanceLogged = true
                                log.warn(ex) { "[배틀 통계 축적] API 점검 중 감지 tag=$tag" }
                            }
                            Outcome.UNDER_MAINTENANCE
                        }
                        is BrawlStarsApiFailure.ResponseError -> {
                            val status = failure.exception.statusCode.value()
                            log.warn(ex) { "[배틀 통계 축적] API 오류 status=$status tag=$tag" }
                            if (status == HttpStatus.TOO_MANY_REQUESTS.value()) Outcome.TOO_MANY_REQUESTS else Outcome.FAILED
                        }
                        is BrawlStarsApiFailure.CommunicationError -> {
                            log.warn(ex) { "[배틀 통계 축적] API 통신 실패 tag=$tag" }
                            Outcome.FAILED
                        }
                        null -> {
                            log.error(ex) { "[배틀 통계 축적] 처리 실패 tag=$tag" }
                            Outcome.FAILED
                        }
                    }
                tally.recordRequest(outcome)
            } catch (ex: Exception) {
                log.error(ex) { "[배틀 통계 축적] 처리 실패 tag=$tag" }
                tally.recordRequest(Outcome.FAILED)
            }
        }

        log.debug { "[배틀 통계 축적] 처리 완료" }
    }

    /** 모은 수를 한 줄로 남기고 0 으로 되돌린다. 모은 것이 없으면 남기지 않는다. DB 를 읽지 않으므로 부른 스레드에서 한다. */
    fun logSummary() {
        val snapshot = tally.drain()
        if (snapshot.isEmpty) return
        log.info { summaryMessage(snapshot) }
    }

    /**
     * 키 이름과 차례를 바꾸지 않는다 — 운영의 관문(실제 호출 수, 모자란 틱, 맞은 비율)이 이 키로 계산한다. 새 키는 끝에 더한다.
     *
     * 수집 필터의 수는 `elapsedMs` 뒤에 둔다. 대상 수(결과 유형별) 다음에, 거른 수를 순위형 → 결과형 → 모름 차례로
     * [CollectionBattleFilterReason] 의 이유마다 0 이어도 싣는다(`filteredRankMinTrophy` 처럼 `filtered` + 유형 + 이유).
     */
    internal fun summaryMessage(snapshot: CollectionBattleAccumulationTallySnapshot): String {
        val targetRate =
            if (snapshot.candidateIds == 0L) {
                "-"
            } else {
                "%.2f".format(Locale.ROOT, snapshot.targetPlayers.toDouble() / snapshot.candidateIds)
            }
        return "[배틀 통계 축적] 요약" +
            " ticks=${snapshot.ticks}" +
            " firstReadShortageTicks=${snapshot.firstReadShortageTicks}" +
            " shortageTicks=${snapshot.shortageTicks}" +
            " maintenanceTicks=${snapshot.maintenanceTicks}" +
            " requests=${snapshot.requests}" +
            " notFound=${snapshot.notFound}" +
            " tooManyRequests=${snapshot.tooManyRequests}" +
            " underMaintenance=${snapshot.underMaintenance}" +
            " failed=${snapshot.failed}" +
            " insertedBattles=${snapshot.insertedBattles}" +
            " candidateIds=${snapshot.candidateIds}" +
            " candidatePlayers=${snapshot.candidatePlayers}" +
            " targetPlayers=${snapshot.targetPlayers}" +
            " targetRate=$targetRate" +
            " failedTicks=${snapshot.failedTicks}" +
            " elapsedMs=${snapshot.elapsedMs}" +
            filterCountsMessage(snapshot)
    }

    private fun filterCountsMessage(snapshot: CollectionBattleAccumulationTallySnapshot): String {
        val counts = snapshot.filterCounts
        val filtered =
            FILTERED_RESULT_TYPES.joinToString("") { (resultType, resultTypeKey) ->
                CollectionBattleFilterReason.entries.joinToString("") { reason ->
                    " filtered$resultTypeKey${filterReasonKey(reason)}=${counts.filteredBattleCount(resultType, reason)}"
                }
            }
        return " targetRankBattles=${counts.targetRankBattles}" +
            " targetResultBattles=${counts.targetResultBattles}" +
            filtered
    }

    // 요약 키의 일부라 이름을 바꾸지 않는다 — enum 이름에서 만들지 않고 따로 적는다
    private fun filterReasonKey(reason: CollectionBattleFilterReason): String =
        when (reason) {
            CollectionBattleFilterReason.AGE -> "Age"
            CollectionBattleFilterReason.EXPANDED -> "Expanded"
            CollectionBattleFilterReason.MISSING_EVENT -> "MissingEvent"
            CollectionBattleFilterReason.FRIENDLY -> "Friendly"
            CollectionBattleFilterReason.DUPLICATE_BRAWLER -> "DuplicateBrawler"
            CollectionBattleFilterReason.MIN_TROPHY -> "MinTrophy"
            CollectionBattleFilterReason.MISSING_MODE -> "MissingMode"
            CollectionBattleFilterReason.TEAM_MISMATCH -> "TeamMismatch"
            CollectionBattleFilterReason.MISSING_RESULT -> "MissingResult"
        }

    /**
     * 분류기는 503 이면 점검을 등록(DB 쓰기)한 뒤 돌려준다. 그 등록이 던져도 503 은 점검으로 돌려준다 — 그래야 실패가 아니라
     * 점검 응답으로 센다. 등록은 다음 503 이 다시 한다.
     */
    private fun classify(ex: Throwable): BrawlStarsApiFailure? =
        try {
            brawlStarsApiFailureClassifier.classify(ex)
        } catch (registerEx: Exception) {
            if (ex !is HttpServerErrorException.ServiceUnavailable) throw registerEx
            log.warn(registerEx) { "[배틀 통계 축적] 점검 등록 실패 — 점검 응답으로 센다" }
            BrawlStarsApiFailure.UnderMaintenance(ex)
        }

    /**
     * 태그마다 가상 스레드에서 battlelog 를 받아 전투로 만든다. 동시에 떠 있는 요청은 서비스 전체에서 [CollectionBattleScheduleProperties.concurrency] 개까지다.
     *
     * 결과 맵은 입력 순서를 따른다. 태그별 `Exception` 은 [Result.failure] 로 담아 나머지 태그를 막지 않고(예외 타입은
     * [BattleLogReader.read] 와 같다. 공식 API 의 예외와 전투를 만들지 못한 응답의 예외다), `Error` 는 그대로 던진다.
     * 모든 태그가 끝날 때까지 기다리며 전체 제한 시간은 두지 않는다 — 건별 read-timeout 과 레이트리밋 대기가 상한이다.
     */
    private fun fetchRecentBattles(tags: List<String>): Map<String, Result<List<Battle>>> =
        Executors.newThreadPerTaskExecutor(Thread.ofVirtual().name("collection-battle-", 0).factory()).use { executor ->
            tags
                .associateWith { tag -> executor.submit(Callable { withRequestPermit { battleLogReader.read(tag) } }) }
                .mapValues { (_, future) ->
                    try {
                        Result.success(future.get())
                    } catch (ex: ExecutionException) {
                        // runCatching 은 Error 까지 Result 에 담으므로 쓰지 않는다
                        val cause = ex.cause ?: ex
                        if (cause is Error) throw cause
                        Result.failure(cause)
                    }
                }
        }

    private inline fun <T> withRequestPermit(block: () -> T): T {
        requestPermits.acquire()
        return try {
            block()
        } finally {
            requestPermits.release()
        }
    }

    /**
     * 표시되고 `ACTIVE` 인 플레이어를 [CollectionBattleScheduleProperties.playerCount] 명까지 읽는다. ID 를 무작위로 골라
     * 정확히 일치하는 줄만 읽으므로 연속 ID 를 읽지 않는다 — stats_player 는 같은 전투의 팀원·상대가 연속 ID 로 적재되므로
     * (core-batch `CollectionPlayerSyncJobItemWriter`), 한 ID 에서 연속 N명을 읽으면 전투 로그가 겹치는 플레이어가
     * 묶여 battle_key 중복으로 걸러지고 수집량이 거의 늘지 않는다.
     * battlelog 404 로 표시된(`BATTLE_LOG_UNAVAILABLE`) 줄과 표시 없는 줄은 뽑지 않는다. 다시 읽고도 모자라면 모자란 채 돌려준다.
     */
    private fun findTargetPlayers(): List<CollectionPlayerEntity> {
        val targets =
            targetReader.read(properties.playerCount, candidateRate) {
                it.statsTarget && it.status == CollectionPlayerStatus.ACTIVE
            }
        tally.recordTick(
            idCount = targets.idCount,
            candidateCount = targets.candidateCount,
            targetCount = targets.targetCount,
            readCount = targets.readCount,
            shortage = targets.players.size < properties.playerCount,
        )
        return targets.players
    }
}
