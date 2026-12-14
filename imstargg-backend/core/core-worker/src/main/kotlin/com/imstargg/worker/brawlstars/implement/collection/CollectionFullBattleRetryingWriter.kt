package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattle
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.dao.TransientDataAccessException
import org.springframework.stereotype.Component

/**
 * 전체 수집 전투 넣기의 재시도 경계. 두 수집자가 같은 전투를 동시에 넣는 유니크 충돌과 일시적 DB 오류를 짧게 다시 해서 흡수한다.
 *
 * 다시 한 수를 돌려줘야 해서 `@Retryable` 대신 손으로 돈다. 시도마다 [CollectionFullBattleWriter.write] 가 새 트랜잭션이다.
 */
@Component
class CollectionFullBattleRetryingWriter(
    private val writer: CollectionFullBattleWriter,
) {
    /**
     * 유니크 충돌이나 일시적 DB 오류면 100ms 뒤 다시 한다. 세 번째도 실패하면 다 쓴 재시도의 수를 담아
     * [CollectionFullBattleWriteFailedException] 을 던진다.
     *
     * 한 번이라도 다시 한 뒤에는 어떤 예외든 그때까지 다시 한 수를 담아 감싼다 — 부르는 쪽이 재시도 수를 잃지 않게 한다.
     * 다시 하기 전에 다시 하지 않는 예외가 나면 감싸지 않고 그대로 던진다. 기다리다 인터럽트되면 인터럽트 표시를 되살리고,
     * 그때까지 다시 한 수와 마지막 DB 예외를 담아 던진다(인터럽트 예외는 suppressed 로 붙인다).
     */
    fun write(battles: List<CollectionFullBattle>): CollectionFullBattleWriteResult {
        var retryCount = 0
        while (true) {
            try {
                return CollectionFullBattleWriteResult(insertedCount = writer.write(battles), retryCount = retryCount)
            } catch (e: Exception) {
                if (!e.isRetryable()) {
                    if (retryCount == 0) throw e
                    throw CollectionFullBattleWriteFailedException(retryCount, e)
                }
                if (retryCount == MAX_RETRY_COUNT) throw CollectionFullBattleWriteFailedException(retryCount, e)
                sleepBeforeRetry(retryCount, e)
                retryCount++
            }
        }
    }

    private fun sleepBeforeRetry(
        retryCount: Int,
        cause: Exception,
    ) {
        try {
            Thread.sleep(RETRY_DELAY_MILLIS)
        } catch (interrupted: InterruptedException) {
            Thread.currentThread().interrupt()
            throw CollectionFullBattleWriteFailedException(
                retryCount = retryCount,
                cause = cause,
                interrupted = true,
            ).apply { addSuppressed(interrupted) }
        }
    }

    private fun Exception.isRetryable(): Boolean = this is DataIntegrityViolationException || this is TransientDataAccessException

    private companion object {
        const val MAX_RETRY_COUNT = 2
        const val RETRY_DELAY_MILLIS = 100L
    }
}
