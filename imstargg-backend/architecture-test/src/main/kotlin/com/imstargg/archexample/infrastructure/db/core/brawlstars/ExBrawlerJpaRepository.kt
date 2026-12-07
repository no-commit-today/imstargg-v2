package com.imstargg.archexample.infrastructure.db.core.brawlstars

import org.springframework.data.jpa.repository.JpaRepository

interface ExBrawlerJpaRepository : JpaRepository<ExBrawlerEntity, Long> {
    fun findAllByName(name: String): List<ExBrawlerEntity>

    fun aggregateByName(name: String): Long
}
