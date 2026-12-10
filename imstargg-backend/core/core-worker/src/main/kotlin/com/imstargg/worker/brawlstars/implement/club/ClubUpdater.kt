package com.imstargg.worker.brawlstars.implement.club

import com.imstargg.client.brawlstars.response.ClubResponse
import com.imstargg.worker.brawlstars.implement.Club
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.resilience.annotation.Retryable
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional

@Component
class ClubUpdater(
    private val clubRepository: ClubRepository,
) {
    /**
     * 신규 클럽 동시 INSERT race(유니크 충돌) 는 1회 재시도로 흡수한다. 재시도는 새 트랜잭션에서 돌고(`RetryConfig`),
     * 그때는 row 가 존재해 SELECT FOR UPDATE 가 정상 동작한다.
     */
    @Retryable(includes = [DataIntegrityViolationException::class], maxRetries = 1)
    @Transactional
    fun update(clubResponse: ClubResponse) {
        val club =
            clubRepository.findWithLockByBrawlStarsTag(clubResponse.tag)
                ?: Club.create(clubResponse)
        club.update(clubResponse)
        clubRepository.save(club)
    }
}
