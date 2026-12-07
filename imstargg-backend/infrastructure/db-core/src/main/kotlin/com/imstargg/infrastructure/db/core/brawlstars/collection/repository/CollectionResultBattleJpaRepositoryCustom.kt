package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity

interface CollectionResultBattleJpaRepositoryCustom {
    fun findAllBattleKeysByCollectionResultBattles(collectionResultBattles: Collection<CollectionResultBattleEntity>): Set<String>
}
