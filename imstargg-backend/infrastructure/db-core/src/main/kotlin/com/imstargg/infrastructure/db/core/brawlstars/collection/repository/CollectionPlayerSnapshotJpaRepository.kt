package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotEntity
import org.springframework.data.jpa.repository.JpaRepository

interface CollectionPlayerSnapshotJpaRepository :
    JpaRepository<CollectionPlayerSnapshotEntity, Long>,
    CollectionPlayerSnapshotJpaRepositoryCustom {
    /** 키와 받은 시각만 읽는다. 묶음(brawlers)을 읽지 않는다. */
    fun findAllByCollectionPlayerIdIn(collectionPlayerIds: Collection<Long>): List<CollectionPlayerSnapshotReceivedAt>
}
