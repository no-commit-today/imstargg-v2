package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity

interface CollectionRankBattleJpaRepositoryCustom {
    fun findAllBattleKeysByCollectionRankBattles(collectionRankBattles: Collection<CollectionRankBattleEntity>): Set<String>
}
