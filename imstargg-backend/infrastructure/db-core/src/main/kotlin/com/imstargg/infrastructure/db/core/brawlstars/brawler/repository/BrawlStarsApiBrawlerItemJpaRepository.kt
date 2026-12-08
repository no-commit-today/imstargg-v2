package com.imstargg.infrastructure.db.core.brawlstars.brawler.repository

import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerItemEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BrawlStarsApiBrawlerItemJpaRepository : JpaRepository<BrawlStarsApiBrawlerItemEntity, Long>
