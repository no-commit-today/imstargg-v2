package com.imstargg.infrastructure.db.core.brawlstars.player.repository

import com.imstargg.infrastructure.db.core.brawlstars.player.ClubEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.ClubMemberEntity
import org.springframework.data.jpa.repository.EntityGraph
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query

interface ClubMemberJpaRepository : JpaRepository<ClubMemberEntity, Long> {
    fun findAllByClub(club: ClubEntity): List<ClubMemberEntity>

    @EntityGraph(attributePaths = ["club"])
    fun findAllByClubIn(clubs: Collection<ClubEntity>): List<ClubMemberEntity>

    /** 이미지 등록 대상을 세려고 저장된 아이콘 id 를 중복 없이 읽는다. */
    @Query("select distinct m.iconBrawlStarsId from ClubMemberEntity m")
    fun findDistinctIconBrawlStarsIds(): List<Long>
}
