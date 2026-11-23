package com.imstargg.infrastructure.db.core.brawlstars.brawler.repository

import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerEntity
import jakarta.persistence.LockModeType
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Lock
import org.springframework.data.jpa.repository.Query

interface BrawlerJpaRepository : JpaRepository<BrawlerEntity, Long> {
    fun findByBrawlStarsId(brawlStarsId: Long): BrawlerEntity?

    @Query("select b.brawlStarsId from BrawlerEntity b where b.deletedAt is null order by b.brawlStarsId")
    fun findActiveBrawlStarsIds(): List<Long>

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from BrawlerEntity b where b.brawlStarsId = :brawlStarsId and b.deletedAt is null")
    fun findActiveForUpdate(brawlStarsId: Long): BrawlerEntity?
}
