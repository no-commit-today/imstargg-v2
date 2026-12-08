package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionResultBattleEntity.Companion.collectionResultBattleEntity
import com.imstargg.support.datetime.toKoreaLocalDate
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManager

internal class CollectionResultBattleJpaRepositoryCustomImpl(
    entityManager: EntityManager,
) : CollectionResultBattleJpaRepositoryCustom {
    private val queryFactory = JPAQueryFactory(entityManager)

    override fun findAllBattleKeysByCollectionResultBattles(
        collectionResultBattles: Collection<CollectionResultBattleEntity>,
    ): Set<String> {
        if (collectionResultBattles.isEmpty()) return emptySet()

        val battleKeys = collectionResultBattles.map { it.battleKey }
        val battleDates = collectionResultBattles.map { it.battleAt.toKoreaLocalDate() }.distinct()

        return queryFactory
            .select(collectionResultBattleEntity.battleKey)
            .from(collectionResultBattleEntity)
            .where(
                collectionResultBattleEntity.battleDate.`in`(battleDates),
                collectionResultBattleEntity.battleKey.`in`(battleKeys),
            ).fetch()
            .toSet()
    }
}
