package com.imstargg.infrastructure.db.core.brawlstars.player.repository

import com.imstargg.core.enums.PlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerEntity
import jakarta.persistence.LockModeType
import org.springframework.data.domain.Pageable
import org.springframework.data.domain.Slice
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Lock
import org.springframework.data.jpa.repository.Query

interface PlayerJpaRepository : JpaRepository<PlayerEntity, Long> {
    fun findByBrawlStarsTag(brawlStarsTag: String): PlayerEntity?

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    fun findWithLockByBrawlStarsTag(brawlStarsTag: String): PlayerEntity?

    fun findTopByStatusOrderByIdDesc(status: PlayerStatus): PlayerEntity?

    fun findAllByStatusAndIdGreaterThanEqualOrderByIdAsc(
        status: PlayerStatus,
        id: Long,
        pageable: Pageable,
    ): List<PlayerEntity>

    fun findAllByBrawlStarsTagStartingWithOrderByTrophiesDescBrawlStarsTagAsc(
        brawlStarsTag: String,
        pageable: Pageable,
    ): Slice<PlayerEntity>

    fun findAllByNameStartingWithOrderByTrophiesDescBrawlStarsTagAsc(
        name: String,
        pageable: Pageable,
    ): Slice<PlayerEntity>

    /** 이미지 등록 대상을 세려고 저장된 아이콘 id 를 중복 없이 읽는다. */
    @Query("select distinct p.iconBrawlStarsId from PlayerEntity p")
    fun findDistinctIconBrawlStarsIds(): List<Long>
}
