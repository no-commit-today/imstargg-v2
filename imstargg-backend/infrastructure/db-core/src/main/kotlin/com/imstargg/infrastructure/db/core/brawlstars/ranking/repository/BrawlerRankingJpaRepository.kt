package com.imstargg.infrastructure.db.core.brawlstars.ranking.repository

import com.imstargg.core.enums.Country
import com.imstargg.infrastructure.db.core.brawlstars.ranking.BrawlerRankingEntity
import org.springframework.data.jpa.repository.JpaRepository
import java.time.Instant

interface BrawlerRankingJpaRepository : JpaRepository<BrawlerRankingEntity, Long> {
    fun findTopByCountryAndBrawlerBrawlStarsIdOrderByCollectedAtDesc(
        country: Country,
        brawlerBrawlStarsId: Long,
    ): BrawlerRankingEntity?

    fun findTopByCountryAndBrawlerBrawlStarsIdAndCollectedAtLessThanOrderByCollectedAtDesc(
        country: Country,
        brawlerBrawlStarsId: Long,
        collectedAt: Instant,
    ): BrawlerRankingEntity?

    fun findAllByCountryAndBrawlerBrawlStarsIdOrderByCollectedAtDesc(
        country: Country,
        brawlerBrawlStarsId: Long,
    ): List<BrawlerRankingEntity>
}
