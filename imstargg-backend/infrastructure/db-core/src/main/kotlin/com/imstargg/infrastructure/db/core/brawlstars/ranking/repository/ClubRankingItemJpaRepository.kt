package com.imstargg.infrastructure.db.core.brawlstars.ranking.repository

import com.imstargg.infrastructure.db.core.brawlstars.ranking.ClubRankingEntity
import com.imstargg.infrastructure.db.core.brawlstars.ranking.ClubRankingItemEntity
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query

interface ClubRankingItemJpaRepository : JpaRepository<ClubRankingItemEntity, Long> {
    fun findAllByClubRanking(clubRanking: ClubRankingEntity): List<ClubRankingItemEntity>

    fun findAllByClubRankingIn(clubRankings: Collection<ClubRankingEntity>): List<ClubRankingItemEntity>

    /** 이미지 등록 대상을 세려고 저장된 배지 id 를 중복 없이 읽는다. */
    @Query("select distinct i.badgeBrawlStarsId from ClubRankingItemEntity i")
    fun findDistinctBadgeBrawlStarsIds(): List<Long>
}
