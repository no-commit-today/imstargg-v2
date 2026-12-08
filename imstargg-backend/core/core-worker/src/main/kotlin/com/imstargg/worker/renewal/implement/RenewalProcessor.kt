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

    /**
     * 전이가 버전 충돌이 아닌 오류로 실패했을 때 DB 를 다시 읽어 판단한다. [renewal] 은 실패한 전이가 메모리에서만
     * 바꿔 둔 상태일 수 있어 그 상태는 믿지 않고 버전만 쓴다. DB 의 버전이 [renewal] 과 같으면(그 사이 아무도 바꾸지
     * 않았으면) 아직 진행 중일 때 FAILED 로 바꾼다. 버전이 다르면 다른 실행이나 재요청의 몫이라 그대로 둔다.
     */
    @Transactional
    fun failIfUnchanged(renewal: RenewalEntity) {
        val current = renewalRepository.findById(requireNotNull(renewal.id)).orElse(null) ?: return
        if (current.version == renewal.version && current.status.isProgressing()) {
            current.toFailed(clock)
        }
    }
}
