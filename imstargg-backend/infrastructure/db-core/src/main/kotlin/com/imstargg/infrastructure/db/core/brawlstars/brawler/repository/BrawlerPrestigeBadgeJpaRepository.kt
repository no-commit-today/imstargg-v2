package com.imstargg.infrastructure.db.core.brawlstars.brawler.repository

import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerPrestigeBadgeEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BrawlerPrestigeBadgeJpaRepository : JpaRepository<BrawlerPrestigeBadgeEntity, Long> {
    fun findAllByBrawlStarsIdIn(brawlStarsIds: Collection<Long>): List<BrawlerPrestigeBadgeEntity>

    fun findByBrawlStarsIdAndBadgeTier(
        brawlStarsId: Long,
        badgeTier: Int,
    ): BrawlerPrestigeBadgeEntity?
}
