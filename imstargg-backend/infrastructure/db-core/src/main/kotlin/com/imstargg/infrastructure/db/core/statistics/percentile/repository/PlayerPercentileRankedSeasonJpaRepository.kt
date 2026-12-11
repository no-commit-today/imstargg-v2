package com.imstargg.infrastructure.db.core.statistics.percentile.repository

import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileRankedSeasonEntity
import org.springframework.data.jpa.repository.JpaRepository

interface PlayerPercentileRankedSeasonJpaRepository : JpaRepository<PlayerPercentileRankedSeasonEntity, Int>
