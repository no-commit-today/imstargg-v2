package com.imstargg.infrastructure.db.core.statistics.percentile.repository

import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileGenerationEntity
import org.springframework.data.jpa.repository.JpaRepository

interface PlayerPercentileGenerationJpaRepository : JpaRepository<PlayerPercentileGenerationEntity, Long> {
    /** 가장 새 세대. 기준 시각이 가장 늦은 것이고 같으면 번호가 큰 것이다. */
    fun findTopByOrderByReferenceAtDescIdDesc(): PlayerPercentileGenerationEntity?

    /** 남길 수가 작아 통째로 읽는다. 새 것부터다. */
    fun findAllByOrderByReferenceAtDescIdDesc(): List<PlayerPercentileGenerationEntity>
}
