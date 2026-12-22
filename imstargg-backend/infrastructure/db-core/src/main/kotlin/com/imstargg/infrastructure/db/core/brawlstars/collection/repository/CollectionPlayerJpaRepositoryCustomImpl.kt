package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionPlayerEntity.Companion.collectionPlayerEntity
import com.querydsl.core.types.dsl.Expressions
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManager

internal class CollectionPlayerJpaRepositoryCustomImpl(
    entityManager: EntityManager,
) : CollectionPlayerJpaRepositoryCustom {
    private val queryFactory = JPAQueryFactory(entityManager)

    /**
     * 층의 크기는 식에 상수로 박는다. 바인드 변수로 넘기면 `select` 와 `group by` 의 매개변수가 서로 다른 것으로 보여
     * PostgreSQL 이 거절한다. H2 에서는 드러나지 않는다.
     */
    override fun countAllByStratum(stratumSize: Long): Map<Long, Long> {
        val stratum = Expressions.numberTemplate(Long::class.javaObjectType, "({0} / ${stratumSize}L)", collectionPlayerEntity.id)
        val count = collectionPlayerEntity.id.count()
        return queryFactory
            .select(stratum, count)
            .from(collectionPlayerEntity)
            .groupBy(stratum)
            .fetch()
            .associate { it.get(stratum)!! to it.get(count)!! }
    }
}
