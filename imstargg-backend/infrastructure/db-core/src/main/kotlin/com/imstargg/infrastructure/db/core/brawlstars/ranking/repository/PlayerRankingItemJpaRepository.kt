package com.imstargg.infrastructure.db.core.brawlstars.ranking.repository

import com.imstargg.infrastructure.db.core.brawlstars.ranking.PlayerRankingEntity
import com.imstargg.infrastructure.db.core.brawlstars.ranking.PlayerRankingItemEntity
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query

interface PlayerRankingItemJpaRepository : JpaRepository<PlayerRankingItemEntity, Long> {
    fun findAllByPlayerRanking(playerRanking: PlayerRankingEntity): List<PlayerRankingItemEntity>

    fun findAllByPlayerRankingIn(playerRankings: Collection<PlayerRankingEntity>): List<PlayerRankingItemEntity>

    @Query("select distinct i.player.iconBrawlStarsId from PlayerRankingItemEntity i")
    fun findDistinctPlayerIconBrawlStarsIds(): List<Long>
}
