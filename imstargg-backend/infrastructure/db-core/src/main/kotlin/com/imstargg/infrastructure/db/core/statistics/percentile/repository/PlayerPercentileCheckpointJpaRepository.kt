package com.imstargg.infrastructure.db.core.statistics.percentile.repository

import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileCheckpointEntity
import org.springframework.data.jpa.repository.JpaRepository

interface PlayerPercentileCheckpointJpaRepository : JpaRepository<PlayerPercentileCheckpointEntity, Long>
