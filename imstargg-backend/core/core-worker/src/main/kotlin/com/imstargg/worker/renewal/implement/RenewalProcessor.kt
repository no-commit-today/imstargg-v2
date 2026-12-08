package com.imstargg.worker.renewal.implement

import com.imstargg.infrastructure.db.core.renewal.RenewalEntity
import com.imstargg.infrastructure.db.core.renewal.repository.RenewalJpaRepository
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional
import java.time.Clock

/**
 * Renewal 상태 전이 트랜잭션 경계. Player/Club 공통.
 * NOT_FOUND 일 때 대상의 삭제 표시는 brawlstars 가 공식 API 404 를 받았을 때 따로 커밋한다.
 */
@Component
class RenewalProcessor(
    private val renewalRepository: RenewalJpaRepository,
    private val clock: Clock,
) {
    @Transactional
    fun executing(renewal: RenewalEntity): RenewalEntity {
        renewal.toExecuting(clock)
        return renewalRepository.save(renewal)
    }

    @Transactional
    fun complete(renewal: RenewalEntity): RenewalEntity {
        renewal.toCompleted(clock)
        return renewalRepository.save(renewal)
    }

    @Transactional
    fun notFound(renewal: RenewalEntity): RenewalEntity {
        renewal.toNotFound(clock)
        return renewalRepository.save(renewal)
    }

    @Transactional
    fun fail(renewal: RenewalEntity): RenewalEntity {
        renewal.toFailed(clock)
        return renewalRepository.save(renewal)
    }
}
