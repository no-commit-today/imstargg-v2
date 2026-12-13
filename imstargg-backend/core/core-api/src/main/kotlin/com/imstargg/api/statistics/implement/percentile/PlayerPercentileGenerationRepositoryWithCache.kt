package com.imstargg.api.statistics.implement.percentile

import com.imstargg.api.statistics.domain.percentile.PlayerPercentileGeneration
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.beans.factory.DisposableBean
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.stereotype.Repository
import java.time.Clock
import java.time.Instant
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock

private val log = KotlinLogging.logger {}

/**
 * 가장 새 세대 하나를 앱 안에 든다. 요청은 DB 를 읽지 않고 든 세대로 바로 답하고, 확인과 읽기는 [readExecutor] 에서 한 번에 하나 돈다.
 * 운영에서 이 읽기가 1초를 넘겨(2026-12-13) 요청의 스레드에서 읽으면 그 요청이 붙잡혔다.
 * 기동 때는 [run] 이 트래픽을 받기 전에 한 번 읽는다(Spring Boot 는 러너가 모두 끝난 뒤에 준비 상태를 켠다).
 */
@Repository
class PlayerPercentileGenerationRepositoryWithCache(
    private val playerPercentileGenerationRepository: PlayerPercentileGenerationRepository,
    private val properties: PlayerPercentileProperties,
    private val clock: Clock,
    private val readExecutor: ExecutorService,
) : ApplicationRunner,
    DisposableBean {
    /** 실행기를 빈으로 받지 않는다. 받으면 Spring Boot 의 작업 실행기가 들어오거나, 빈으로 두면 그 자동 설정이 꺼질 수 있다 */
    @Autowired
    constructor(
        playerPercentileGenerationRepository: PlayerPercentileGenerationRepository,
        properties: PlayerPercentileProperties,
        clock: Clock,
    ) : this(
        playerPercentileGenerationRepository = playerPercentileGenerationRepository,
        properties = properties,
        clock = clock,
        readExecutor =
            Executors.newSingleThreadExecutor { runnable ->
                Thread(runnable, READ_THREAD_NAME).apply { isDaemon = true }
            },
    )

    private val readLock = ReentrantLock()

    /** 실행기에 넘긴 확인이 줄에 있거나 도는 중이다 */
    private val readInProgress = AtomicBoolean(false)

    @Volatile
    private var latest: PlayerPercentileGeneration? = null

    @Volatile
    private var lastReadAt: Instant? = null

    /**
     * 들고 있는 가장 새 세대. 세대가 없거나 아직 읽지 못했으면 null. DB 를 읽지 않고, 기다리지 않고, 예외를 던지지 않는다.
     * 확인할 때가 됐으면 확인 하나를 실행기에 넘긴다. 새 세대는 그 확인이 끝난 뒤의 호출부터 보인다.
     */
    fun findLatest(): PlayerPercentileGeneration? {
        if (isReadDue(clock.instant()) && readInProgress.compareAndSet(false, true)) {
            try {
                readExecutor.execute(::readLatestIfDue)
            } catch (ex: RejectedExecutionException) {
                // 실행기가 닫히는 중이다. 다음 호출이 다시 넘길 수 있게 풀어 둔다
                readInProgress.set(false)
            }
        }
        return latest
    }

    /** 부른 스레드에서 간격을 따지지 않고 확인과 읽기를 끝낸다. 뒤의 확인과 함께 돌지 않는다. 예외를 던지지 않는다. */
    fun readLatest() {
        readLock.withLock {
            try {
                read(clock.instant())
            } catch (ex: Exception) {
                // read 는 던지지 않는다. 여기에는 시계가 던진 것만 온다. 기동이 이것으로 실패하지 않게 한다
                log.warn(ex) { "[플레이어 백분위 조회] 가장 새 세대 읽기 실패" }
            }
        }
    }

    override fun run(args: ApplicationArguments) {
        readLatest()
    }

    override fun destroy() {
        readExecutor.shutdownNow()
    }

    private fun readLatestIfDue() {
        try {
            readLock.withLock {
                val now = clock.instant()
                // 넘긴 뒤 readLatest() 가 막 읽었을 수 있다
                if (isReadDue(now)) {
                    read(now)
                }
            }
        } finally {
            // 마지막 확인을 적은 뒤에 푼다. 먼저 풀면 그 틈의 호출이 확인을 하나 더 넘긴다
            readInProgress.set(false)
        }
    }

    private fun isReadDue(now: Instant): Boolean {
        val readAt = lastReadAt ?: return true
        return !now.isBefore(readAt.plus(properties.latestGenerationReadInterval))
    }

    private fun read(now: Instant) {
        val startedAt = System.nanoTime()
        val previousId = latest?.id
        try {
            val latestId = playerPercentileGenerationRepository.findLatestId()
            if (latestId == null) {
                latest = null
            } else if (latestId != previousId) {
                // 번호와 세대 사이에 세대가 지워졌으면 null 을 든다(세대가 없다)
                latest = playerPercentileGenerationRepository.find(latestId)
            }
            val heldId = latest?.id
            if (heldId != previousId) {
                val readMs = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - startedAt)
                log.info {
                    "[플레이어 백분위 조회] 든 세대를 바꿨다 - " +
                        "generationId=${heldId ?: "없음"}, previousGenerationId=${previousId ?: "없음"}, readMs=$readMs"
                }
            }
        } catch (ex: Exception) {
            log.warn(ex) { "[플레이어 백분위 조회] 가장 새 세대 읽기 실패" }
        } finally {
            // 실패한 때도 마지막 확인으로 적는다. 다음 확인은 간격 뒤다
            lastReadAt = now
        }
    }

    companion object {
        private const val READ_THREAD_NAME = "player-percentile-generation-read"
    }
}
