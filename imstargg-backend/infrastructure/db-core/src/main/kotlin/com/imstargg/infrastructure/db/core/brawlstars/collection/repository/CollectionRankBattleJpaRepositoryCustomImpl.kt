package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionRankBattleEntity.Companion.collectionRankBattleEntity
import com.imstargg.support.datetime.toKoreaLocalDate
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManager

internal class CollectionRankBattleJpaRepositoryCustomImpl(
    entityManager: EntityManager,
) : CollectionRankBattleJpaRepositoryCustom {
    private val queryFactory = JPAQueryFactory(entityManager)

    override fun findAllBattleKeysByCollectionRankBattles(collectionRankBattles: Collection<CollectionRankBattleEntity>): Set<String> {
        if (collectionRankBattles.isEmpty()) return emptySet()

        val battleKeys = collectionRankBattles.map { it.battleKey }
        val battleDates = collectionRankBattles.map { it.battleAt.toKoreaLocalDate() }.distinct()

        return queryFactory
            .select(collectionRankBattleEntity.battleKey)
            .from(collectionRankBattleEntity)
            .where(
                collectionRankBattleEntity.battleDate.`in`(battleDates),
                collectionRankBattleEntity.battleKey.`in`(battleKeys),
            ).fetch()
            .toSet()
    }
}
