package com.imstargg.batch.brawlstars.implement.profile

import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component
import org.springframework.web.client.HttpServerErrorException
import java.util.concurrent.Callable
import java.util.concurrent.ExecutorCompletionService
import java.util.concurrent.Executors
import kotlin.time.TimeSource

private val log = KotlinLogging.logger {}

/**
 * 대상을 앞에서부터 [CONCURRENCY]개씩 함께 받는다. 하나가 실패해도 로그를 남기고 다음으로 넘어간다.
 *
 * 멈추는 때는 둘이고, 새 대상을 꺼내지 않을 뿐 하던 것은 끝낸다.
 * - API 점검(503): 그 예외를 그대로 올린다. 정상으로 끝낼지는 부른 쪽이 정한다.
 * - 잇단 실패 [MAX_CONSECUTIVE_FAILURES]번: 키나 응답 형식처럼 모두에게 걸린 문제로 보고 [IllegalStateException] 을 올린다.
 *
 * 일을 맡기고 세는 것은 부른 스레드 하나가 하므로 세는 값에 잠금이 없다.
 */
@Component
class RankingProfileCollectExecutor {
    fun execute(
        stepName: String,
        tags: List<String>,
        collect: (String) -> RankingProfileCollectOutcome,
    ) {
        val startedAt = TimeSource.Monotonic.markNow()
        val counts = mutableMapOf<RankingProfileCollectOutcome, Int>()
        var failureCount = 0
        try {
            // 공용 풀을 쓰지 않는다. 코어가 적은 곳에서는 공용 풀의 일꾼이 하나라 함께 돌지 않는다
            Executors.newFixedThreadPool(CONCURRENCY).use { pool ->
                val completions = ExecutorCompletionService<Pair<String, Result<RankingProfileCollectOutcome>>>(pool)
                val remainingTags = tags.iterator()
                var runningCount = 0
                var consecutiveFailureCount = 0
                var stopCause: Exception? = null

                fun submitNext() {
                    if (stopCause != null || !remainingTags.hasNext()) return
                    val tag = remainingTags.next()
                    completions.submit(Callable { tag to runCatching { collect(tag) } })
                    runningCount++
                }

                repeat(CONCURRENCY) { submitNext() }
                while (runningCount > 0) {
                    val (tag, result) = completions.take().get()
                    runningCount--
                    val ex = result.exceptionOrNull()
                    when {
                        ex == null -> {
                            counts.merge(result.getOrThrow(), 1, Int::plus)
                            consecutiveFailureCount = 0
                        }

                        ex is HttpServerErrorException.ServiceUnavailable -> {
                            stopCause = stopCause ?: ex
                        }

                        ex !is Exception -> {
                            throw ex
                        }

                        else -> {
                            log.warn(ex) { "[$stepName] 수집 실패 tag=$tag" }
                            failureCount++
                            consecutiveFailureCount++
                            if (consecutiveFailureCount >= MAX_CONSECUTIVE_FAILURES) {
                                stopCause = stopCause ?: IllegalStateException("[$stepName] 잇달아 ${consecutiveFailureCount}번 실패", ex)
                            }
                        }
                    }
                    submitNext()
                }
                stopCause?.let { throw it }
            }
        } finally {
            log.info {
                val savedCount = counts[RankingProfileCollectOutcome.SAVED] ?: 0
                val alreadySavedCount = counts[RankingProfileCollectOutcome.ALREADY_SAVED] ?: 0
                val notFoundCount = counts[RankingProfileCollectOutcome.NOT_FOUND] ?: 0
                val remainingCount = tags.size - savedCount - alreadySavedCount - notFoundCount - failureCount
                "[$stepName] 대상 ${tags.size}건 - 저장 ${savedCount}건, 이미 있음 ${alreadySavedCount}건, 없음 ${notFoundCount}건, " +
                    "실패 ${failureCount}건, 남음 ${remainingCount}건 (${startedAt.elapsedNow().inWholeSeconds}초)"
            }
        }
    }

    private companion object {
        /** 커넥션 풀(5) 안에서 한 자리를 남긴다. */
        const val CONCURRENCY = 4
        const val MAX_CONSECUTIVE_FAILURES = 20
    }
}
