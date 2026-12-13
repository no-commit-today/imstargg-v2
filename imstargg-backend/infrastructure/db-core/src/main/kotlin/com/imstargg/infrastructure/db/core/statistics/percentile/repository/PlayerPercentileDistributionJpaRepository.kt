package com.imstargg.infrastructure.db.core.statistics.percentile.repository

import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileDistributionEntity
import org.springframework.data.jpa.repository.JpaRepository

interface PlayerPercentileDistributionJpaRepository : JpaRepository<PlayerPercentileDistributionEntity, Long> {
    fun findAllByGenerationId(generationId: Long): List<PlayerPercentileDistributionEntity>

    /** 지울 세대의 줄을 ID 만 읽는다. 지울 때는 `deleteAllByIdInBatch` 를 쓴다. */
    fun findAllByGenerationIdIn(generationIds: Collection<Long>): List<PlayerPercentileDistributionId>
}
