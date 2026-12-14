package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionFullBattleEntity
import org.springframework.data.jpa.repository.JpaRepository

interface CollectionFullBattleJpaRepository :
    JpaRepository<CollectionFullBattleEntity, Long>,
    CollectionFullBattleJpaRepositoryCustom
