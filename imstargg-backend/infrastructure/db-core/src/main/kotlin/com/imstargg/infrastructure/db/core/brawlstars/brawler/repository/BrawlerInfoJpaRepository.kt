package com.imstargg.infrastructure.db.core.brawlstars.brawler.repository

import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerInfoEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BrawlerInfoJpaRepository : JpaRepository<BrawlerInfoEntity, Long> {
    fun findByBrawlerBrawlStarsId(brawlerBrawlStarsId: Long): BrawlerInfoEntity?
}
