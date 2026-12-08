package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import org.springframework.data.jpa.repository.JpaRepository
import java.time.LocalDate

interface CollectionRankBattleJpaRepository :
    JpaRepository<CollectionRankBattleEntity, Long>,
    CollectionRankBattleJpaRepositoryCustom {
    fun existsByBattleDateAndEventBrawlStarsId(
        battleDate: LocalDate,
        eventBrawlStarsId: Long,
    ): Boolean
}
