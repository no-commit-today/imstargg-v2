package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattle
import org.springframework.dao.DataAccessException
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
     */
    fun write(battles: List<CollectionFullBattle>): CollectionFullBattleWriteResult {
        var retryCount = 0
        while (true) {
            try {
                return CollectionFullBattleWriteResult(insertedCount = writer.write(battles), retryCount = retryCount)
            } catch (e: DataAccessException) {
                if (e !is DataIntegrityViolationException && e !is TransientDataAccessException) throw e
                if (retryCount == MAX_RETRY_COUNT) throw CollectionFullBattleWriteFailedException(retryCount, e)
                retryCount++
                Thread.sleep(RETRY_DELAY_MILLIS)
            }
        }
    }

    private companion object {
        const val MAX_RETRY_COUNT = 2
        const val RETRY_DELAY_MILLIS = 100L
    }
}
