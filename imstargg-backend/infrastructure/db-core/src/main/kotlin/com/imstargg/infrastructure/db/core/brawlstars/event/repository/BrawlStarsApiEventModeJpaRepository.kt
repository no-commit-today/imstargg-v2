package com.imstargg.infrastructure.db.core.brawlstars.event.repository

import com.imstargg.infrastructure.db.core.brawlstars.event.BrawlStarsApiEventModeEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BrawlStarsApiEventModeJpaRepository : JpaRepository<BrawlStarsApiEventModeEntity, Long>
