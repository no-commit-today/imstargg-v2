package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionFullBattleEntity.Companion.collectionFullBattleEntity
import com.querydsl.core.types.Projections
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManager
import java.time.LocalDate

internal class CollectionFullBattleJpaRepositoryCustomImpl(
    entityManager: EntityManager,
) : CollectionFullBattleJpaRepositoryCustom {
    private val queryFactory = JPAQueryFactory(entityManager)

    override fun findAllBattleKeys(
        battleDates: Collection<LocalDate>,
        battleKeys: Collection<String>,
    ): Set<String> {
        if (battleDates.isEmpty() || battleKeys.isEmpty()) return emptySet()

        return queryFactory
            .select(collectionFullBattleEntity.battleKey)
            .from(collectionFullBattleEntity)
            .where(
                collectionFullBattleEntity.battleDate.`in`(battleDates),
                collectionFullBattleEntity.battleKey.`in`(battleKeys),
            ).fetch()
            .toSet()
    }

    override fun findDistinctEvents(
        battleDate: LocalDate,
        excludedType: String,
    ): List<CollectionFullBattleEvent> =
        queryFactory
            .select(
                Projections.constructor(
                    CollectionFullBattleEvent::class.java,
                    collectionFullBattleEntity.eventBrawlStarsId,
                    collectionFullBattleEntity.eventModeBrawlStarsId,
                    collectionFullBattleEntity.eventMap,
                ),
            ).distinct()
            .from(collectionFullBattleEntity)
            .where(
                collectionFullBattleEntity.battleDate.eq(battleDate),
                collectionFullBattleEntity.type.isNull.or(collectionFullBattleEntity.type.ne(excludedType)),
            ).fetch()
}
