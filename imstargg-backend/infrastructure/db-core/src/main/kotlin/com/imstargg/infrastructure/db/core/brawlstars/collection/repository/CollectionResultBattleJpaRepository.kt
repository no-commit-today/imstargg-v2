package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import org.springframework.data.jpa.repository.JpaRepository
import java.time.LocalDate

interface CollectionResultBattleJpaRepository :
    JpaRepository<CollectionResultBattleEntity, Long>,
    CollectionResultBattleJpaRepositoryCustom {
    fun existsByBattleDateAndEventBrawlStarsId(
        battleDate: LocalDate,
        eventBrawlStarsId: Long,
    ): Boolean
}
