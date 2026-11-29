package com.imstargg.infrastructure.db.core.brawlstars.event.repository

import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventRotationEntity
import org.springframework.data.jpa.repository.JpaRepository
import java.time.Instant

interface BattleEventRotationJpaRepository : JpaRepository<BattleEventRotationEntity, Long> {
    fun findTopByOrderByCollectedAtDesc(): BattleEventRotationEntity?

    /** `collectedAt` 이 [start] 이상 [end] 미만인 로테이션을 찾는다. */
    fun findAllByCollectedAtGreaterThanEqualAndCollectedAtLessThan(
        start: Instant,
        end: Instant,
    ): List<BattleEventRotationEntity>

    /** `collectedAt` 이 [collectedAt] 보다 이른 로테이션 중 가장 늦은 것(바로 앞 수집분)을 찾는다. */
    fun findTopByCollectedAtLessThanOrderByCollectedAtDesc(collectedAt: Instant): BattleEventRotationEntity?
}
