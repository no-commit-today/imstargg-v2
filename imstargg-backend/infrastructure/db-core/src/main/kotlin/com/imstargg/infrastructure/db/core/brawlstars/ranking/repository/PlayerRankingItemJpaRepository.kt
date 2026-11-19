package com.imstargg.infrastructure.db.core.brawlstars.ranking.repository

import com.imstargg.infrastructure.db.core.brawlstars.ranking.PlayerRankingEntity
import com.imstargg.infrastructure.db.core.brawlstars.ranking.PlayerRankingItemEntity
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query

interface PlayerRankingItemJpaRepository : JpaRepository<PlayerRankingItemEntity, Long> {
    fun findAllByPlayerRanking(playerRanking: PlayerRankingEntity): List<PlayerRankingItemEntity>

    fun findAllByPlayerRankingIn(playerRankings: Collection<PlayerRankingEntity>): List<PlayerRankingItemEntity>

    /** 이미지 등록 대상을 세려고 저장된 아이콘 id 를 중복 없이 읽는다. */
    @Query("select distinct i.player.iconBrawlStarsId from PlayerRankingItemEntity i")
    fun findDistinctPlayerIconBrawlStarsIds(): List<Long>
}
