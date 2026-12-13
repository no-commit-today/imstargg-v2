package com.imstargg.api.statistics.implement.percentile

import com.imstargg.api.statistics.domain.percentile.PlayerPercentileGeneration
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Repository
import java.time.Clock
import java.time.Instant
import java.util.concurrent.TimeUnit
import java.util.concurrent.locks.ReentrantLock

private val log = KotlinLogging.logger {}

@Repository
class PlayerPercentileGenerationRepositoryWithCache(
    private val playerPercentileGenerationRepository: PlayerPercentileGenerationRepository,
    private val properties: PlayerPercentileProperties,
    private val clock: Clock,
) {
    private val readLock = ReentrantLock()

    @Volatile
    private var latest: PlayerPercentileGeneration? = null

    @Volatile
    private var lastReadAt: Instant? = null

    /** 들고 있는 가장 새 세대. 세대가 없거나 아직 읽지 못했으면 null. 예외를 던지지 않는다. */
    fun findLatest(): PlayerPercentileGeneration? {
        if (!isReadDue(clock.instant())) return latest
        // 한 스레드만 확인한다. 나머지는 기다리지 않고 들고 있는 세대로 답한다
        if (!readLock.tryLock()) return latest
        try {
            val now = clock.instant()
            // 잠금을 잡기 전에 다른 스레드가 막 확인을 끝냈을 수 있다
            if (isReadDue(now)) {
                readLatest(now)
            }
        } finally {
            readLock.unlock()
        }
        return latest
    }

    private fun isReadDue(now: Instant): Boolean {
        val readAt = lastReadAt ?: return true
        return !now.isBefore(readAt.plus(properties.latestGenerationReadInterval))
    }

    private fun readLatest(now: Instant) {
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
}
