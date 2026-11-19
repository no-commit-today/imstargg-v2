package com.imstargg.infrastructure.db.core.brawlstars.ranking.repository

import com.imstargg.infrastructure.db.core.brawlstars.ranking.BrawlerRankingEntity
import com.imstargg.infrastructure.db.core.brawlstars.ranking.BrawlerRankingItemEntity
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query

interface BrawlerRankingItemJpaRepository : JpaRepository<BrawlerRankingItemEntity, Long> {
    fun findAllByBrawlerRanking(brawlerRanking: BrawlerRankingEntity): List<BrawlerRankingItemEntity>

    fun findAllByBrawlerRankingIn(brawlerRankings: Collection<BrawlerRankingEntity>): List<BrawlerRankingItemEntity>

    /** 이미지 등록 대상을 세려고 저장된 아이콘 id 를 중복 없이 읽는다. */
    @Query("select distinct i.player.iconBrawlStarsId from BrawlerRankingItemEntity i")
    fun findDistinctPlayerIconBrawlStarsIds(): List<Long>
}
