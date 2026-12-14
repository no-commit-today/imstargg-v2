package com.imstargg.worker.brawlstars.application.collection

import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleAccumulationTally
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleAccumulationTally.Outcome
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleAccumulationTallySnapshot
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleLog
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerCandidateRate
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailure
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailureClassifier
import com.imstargg.worker.brawlstars.implement.collection.CollectionFullBattleLogReader
import com.imstargg.worker.brawlstars.implement.collection.CollectionFullBattleRetryingWriter
import com.imstargg.worker.brawlstars.implement.collection.CollectionFullBattleScheduleProperties
import com.imstargg.worker.brawlstars.implement.collection.CollectionFullBattleWriteFailedException
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerStatusUpdater
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerTargetReader
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceChecker
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.client.HttpServerErrorException
import java.time.Clock
import java.util.Locale
import java.util.concurrent.Executor
import java.util.concurrent.atomic.AtomicBoolean

private val log = KotlinLogging.logger {}

/**
 * 수집 대상 플레이어 풀 전체에서 `ACTIVE` 인 플레이어를 뽑아(표시를 가리지 않는다) battlelog 를 받고 전체 수집 전투로 쌓는다.
 *
 * 틱은 일을 [executor] 에 넘기고 바로 돌아온다 — 스케줄 스레드는 전투 수집과 함께 쓰므로 거기서 DB · API 를 부르지 않는다.
 * 앞 틱의 일이 아직 돌고 있으면 그 틱은 넘긴다. 뽑은 플레이어는 한 명씩 차례로 부른다(함께 도는 요청은 없다).
 *
 * 트랜잭션을 두지 않는다 — [CollectionFullBattleRetryingWriter] 는 시도마다 새 트랜잭션이라 부르는 쪽이 트랜잭션 밖이어야
 * 다시 하는 뜻이 있고, 공식 API 호출과 재시도 사이의 쉼에 DB 연결을 쥐지 않는다.
 */
@Service
class CollectionFullBattleAccumulationService(
    private val properties: CollectionFullBattleScheduleProperties,
    private val targetReader: CollectionPlayerTargetReader,
    private val logReader: CollectionFullBattleLogReader,
    private val retryingWriter: CollectionFullBattleRetryingWriter,
    private val statusUpdater: CollectionPlayerStatusUpdater,
    private val maintenanceChecker: BrawlStarsApiMaintenanceChecker,
    private val failureClassifier: BrawlStarsApiFailureClassifier,
    @param:Qualifier("collectionFullBattleAccumulationExecutor") private val executor: Executor,
    clock: Clock,
) {
    private val running = AtomicBoolean(false)
    private val candidateRate = CollectionPlayerCandidateRate()
    private val tally = CollectionFullBattleAccumulationTally(clock)

    /** 바로 돌아온다. 앞 틱이 돌고 있으면 넘긴 틱으로 세고 돌아온다. 실행기가 일을 받지 못하면 실패한 틱으로 세고 던진다. */
    fun accumulate() {
        if (!running.compareAndSet(false, true)) {
            tally.recordSkippedTick()
            return
        }
        try {
            executor.execute {
                try {
                    runTick()
                } catch (ex: Exception) {
                    tally.recordFailedTick()
                    log.error(ex) { "[전체 전투 수집] 틱 처리 실패" }
                } finally {
                    running.set(false)
                }
            }
        } catch (ex: Throwable) {
            // 넘기지 못했으면(끄는 중의 거절 등) 일이 돌지 않으므로 여기서 되돌린다 — 안 그러면 다음 틱이 모두 넘겨진다
            running.set(false)
            tally.recordFailedTick()
            throw ex
        }
    }

    /** 모은 수를 한 줄로 남기고 0 으로 되돌린다. 모은 것이 없으면 남기지 않는다. DB 를 읽지 않으므로 부른 스레드에서 한다. */
    fun logSummary() {
        val snapshot = tally.drain()
        if (snapshot.isEmpty) return
        log.info { summaryMessage(snapshot) }
    }

    /** 키 이름과 차례를 바꾸지 않는다 — 운영의 관문이 이 키로 계산한다. 새 키는 끝에 더한다. */
    internal fun summaryMessage(snapshot: CollectionFullBattleAccumulationTallySnapshot): String {
        val targetRate =
            if (snapshot.candidateIds == 0L) {
                "-"
            } else {
                "%.2f".format(Locale.ROOT, snapshot.targetPlayers.toDouble() / snapshot.candidateIds)
            }
        return "[전체 전투 수집] 요약" +
            " ticks=${snapshot.ticks}" +
            " skippedTicks=${snapshot.skippedTicks}" +
            " maintenanceTicks=${snapshot.maintenanceTicks}" +
            " firstReadShortageTicks=${snapshot.firstReadShortageTicks}" +
            " shortageTicks=${snapshot.shortageTicks}" +
            " failedTicks=${snapshot.failedTicks}" +
            " requests=${snapshot.requests}" +
            " notFound=${snapshot.notFound}" +
            " tooManyRequests=${snapshot.tooManyRequests}" +
            " underMaintenance=${snapshot.underMaintenance}" +
            " failed=${snapshot.failed}" +
            " writeFailed=${snapshot.writeFailed}" +
            " receivedBattles=${snapshot.receivedBattles}" +
            " unbuildableBattles=${snapshot.unbuildableBattles}" +
            " insertedBattles=${snapshot.insertedBattles}" +
            " retries=${snapshot.retries}" +
            " candidateIds=${snapshot.candidateIds}" +
            " candidatePlayers=${snapshot.candidatePlayers}" +
            " targetPlayers=${snapshot.targetPlayers}" +
            " targetRate=$targetRate" +
            " elapsedMs=${snapshot.elapsedMs}"
    }

    private fun runTick() {
        if (maintenanceChecker.isUnderMaintenance()) {
            tally.recordMaintenanceTick()
            return
        }
        for (player in findTargetPlayers()) {
            // 끄는 중의 인터럽트면 남은 플레이어를 부르지 않는다 — 표시는 그대로 두어 실행기가 본다
            if (Thread.currentThread().isInterrupted) {
                log.warn { "[전체 전투 수집] 인터럽트되어 남은 플레이어를 부르지 않는다" }
                break
            }
            val outcome = accumulateOne(player)
            // 점검(503)과 호출 한도(429)는 같은 틱의 다음 호출도 같은 응답을 받는다 — 남은 플레이어를 부르지 않는다
            if (outcome == Outcome.UNDER_MAINTENANCE || outcome == Outcome.TOO_MANY_REQUESTS) break
        }
    }

    /**
     * `ACTIVE` 인 플레이어를 [CollectionFullBattleScheduleProperties.playerCount] 명까지 뽑는다. 표시는 가리지 않는다.
     * 다시 읽고도 모자라면 모자란 틱으로 세고 받은 만큼만 돌려준다.
     */
    private fun findTargetPlayers(): List<CollectionPlayerEntity> {
        val targets = targetReader.read(properties.playerCount, candidateRate) { it.status == CollectionPlayerStatus.ACTIVE }
        tally.recordTick(
            idCount = targets.idCount,
            candidateCount = targets.candidateCount,
            targetCount = targets.targetCount,
            readCount = targets.readCount,
            shortage = targets.players.size < properties.playerCount,
        )
        return targets.players
    }

    /** 한 플레이어의 battlelog 를 받아 저장하고 그 요청을 한 번 센다. 예외를 밖으로 내지 않는다. */
    private fun accumulateOne(player: CollectionPlayerEntity): Outcome {
        val tag = player.brawlStarsTag
        val battleLog =
            try {
                logReader.read(tag)
            } catch (ex: Exception) {
                return failureOutcome(player, ex).also { tally.recordRequest(it) }
            }
        return write(tag, battleLog)
    }

    /** 저장이 던지면 쓰기 실패로 세고 그 호출의 전투는 버린다. 받은 수와 만들 수 없던 수는 호출이 성공했으므로 센다. */
    private fun write(
        tag: String,
        battleLog: CollectionFullBattleLog,
    ): Outcome {
        val result =
            try {
                retryingWriter.write(battleLog.battles)
            } catch (ex: Exception) {
                log.error(ex) { "[전체 전투 수집] 저장 실패 tag=$tag" }
                tally.recordRequest(
                    outcome = Outcome.WRITE_FAILED,
                    receivedBattleCount = battleLog.battles.size,
                    unbuildableBattleCount = battleLog.unbuildableCount,
                    // 한 번도 다시 하지 않은 채 난, 다시 하지 않는 오류는 감싸지 않고 그대로 온다
                    retryCount = (ex as? CollectionFullBattleWriteFailedException)?.retryCount ?: 0,
                )
                return Outcome.WRITE_FAILED
            }
        tally.recordRequest(
            outcome = Outcome.SUCCEEDED,
            receivedBattleCount = battleLog.battles.size,
            unbuildableBattleCount = battleLog.unbuildableCount,
            insertedBattleCount = result.insertedCount,
            retryCount = result.retryCount,
        )
        return Outcome.SUCCEEDED
    }

    /**
     * battlelog 를 받지 못한 까닭을 가른다. 503 이면 분류기가 점검을 등록한다. 등록이 던져도 503 은 점검으로 센다.
     * 404 표시가 던지면 실패로 센다.
     */
    private fun failureOutcome(
        player: CollectionPlayerEntity,
        ex: Exception,
    ): Outcome {
        val tag = player.brawlStarsTag
        return try {
            when (val failure = classify(ex)) {
                // battlelog 404 는 /players 가 살아 있는 계정에서도 온다 — 계정을 지우지 않고 수집 대상에서만 뺀다
                is BrawlStarsApiFailure.NotFound -> {
                    statusUpdater.markBattleLogUnavailable(player.id!!)
                    log.info { "[전체 전투 수집] battlelog 없음(404) — 수집 제외 tag=$tag" }
                    Outcome.NOT_FOUND
                }
                is BrawlStarsApiFailure.UnderMaintenance -> {
                    log.warn(ex) { "[전체 전투 수집] API 점검 중 감지 tag=$tag" }
                    Outcome.UNDER_MAINTENANCE
                }
                is BrawlStarsApiFailure.ResponseError -> {
                    val status = failure.exception.statusCode.value()
                    log.warn(ex) { "[전체 전투 수집] API 오류 status=$status tag=$tag" }
                    if (status == HttpStatus.TOO_MANY_REQUESTS.value()) Outcome.TOO_MANY_REQUESTS else Outcome.FAILED
                }
                is BrawlStarsApiFailure.CommunicationError -> {
                    log.warn(ex) { "[전체 전투 수집] API 통신 실패 tag=$tag" }
                    Outcome.FAILED
                }
                null -> {
                    log.error(ex) { "[전체 전투 수집] 처리 실패 tag=$tag" }
                    Outcome.FAILED
                }
            }
        } catch (markEx: Exception) {
            log.error(markEx) { "[전체 전투 수집] 처리 실패 tag=$tag" }
            Outcome.FAILED
        }
    }

    /**
     * 분류기는 503 이면 점검을 등록(DB 쓰기)한 뒤 돌려준다. 그 등록이 던져도 503 은 점검으로 돌려준다 — 그래야 이 틱의
     * 남은 플레이어를 부르지 않는다. 등록은 다음 503 이 다시 한다.
     */
    private fun classify(ex: Exception): BrawlStarsApiFailure? =
        try {
            failureClassifier.classify(ex)
        } catch (registerEx: Exception) {
            if (ex !is HttpServerErrorException.ServiceUnavailable) throw registerEx
            log.warn(registerEx) { "[전체 전투 수집] 점검 등록 실패 — 이 틱은 점검으로 멈춘다" }
            BrawlStarsApiFailure.UnderMaintenance(ex)
        }
}
