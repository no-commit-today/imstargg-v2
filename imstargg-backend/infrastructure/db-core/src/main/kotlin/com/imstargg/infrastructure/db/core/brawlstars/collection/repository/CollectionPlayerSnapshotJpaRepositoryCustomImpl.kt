package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionPlayerSnapshotEntity.Companion.collectionPlayerSnapshotEntity
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManager
import java.time.Instant

internal class CollectionPlayerSnapshotJpaRepositoryCustomImpl(
    entityManager: EntityManager,
) : CollectionPlayerSnapshotJpaRepositoryCustom {
    private val queryFactory = JPAQueryFactory(entityManager)

    /** 조건은 `received_at >= t and (received_at > t or id > i)` 로 쓴다(인덱스 범위 시작을 위해). */
    override fun findAllAfter(
        receivedAt: Instant,
        collectionPlayerId: Long,
        limit: Long,
    ): List<CollectionPlayerSnapshotEntity> =
        queryFactory
            .selectFrom(collectionPlayerSnapshotEntity)
            .where(
                collectionPlayerSnapshotEntity.receivedAt.goe(receivedAt),
                collectionPlayerSnapshotEntity.receivedAt
                    .gt(receivedAt)
                    .or(collectionPlayerSnapshotEntity.collectionPlayerId.gt(collectionPlayerId)),
            ).orderBy(
                collectionPlayerSnapshotEntity.receivedAt.asc(),
                collectionPlayerSnapshotEntity.collectionPlayerId.asc(),
            ).limit(limit)
            .fetch()
}
