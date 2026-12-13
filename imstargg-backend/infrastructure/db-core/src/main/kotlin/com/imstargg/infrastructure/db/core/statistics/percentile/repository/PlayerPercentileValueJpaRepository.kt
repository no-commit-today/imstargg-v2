package com.imstargg.infrastructure.db.core.statistics.percentile.repository

import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueEntity
import org.springframework.data.jpa.repository.JpaRepository

interface PlayerPercentileValueJpaRepository :
    JpaRepository<PlayerPercentileValueEntity, Long>,
    PlayerPercentileValueJpaRepositoryCustom
