package com.imstargg.infrastructure.db.core.brawlstars.brawler.repository

import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BrawlStarsApiBrawlerJpaRepository : JpaRepository<BrawlStarsApiBrawlerEntity, Long>
