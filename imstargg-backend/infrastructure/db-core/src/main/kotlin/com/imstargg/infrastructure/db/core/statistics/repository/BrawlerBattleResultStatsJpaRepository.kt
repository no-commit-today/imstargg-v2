package com.imstargg.infrastructure.db.core.statistics.repository

import com.imstargg.infrastructure.db.core.statistics.BrawlerBattleResultStatsEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BrawlerBattleResultStatsJpaRepository :
    JpaRepository<BrawlerBattleResultStatsEntity, Long>,
    BrawlerBattleResultStatsJpaRepositoryCustom
