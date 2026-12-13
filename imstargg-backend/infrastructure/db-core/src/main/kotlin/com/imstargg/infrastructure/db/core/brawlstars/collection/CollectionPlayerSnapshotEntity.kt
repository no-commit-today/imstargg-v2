package com.imstargg.infrastructure.db.core.brawlstars.collection

import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Embedded
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.PostLoad
import jakarta.persistence.PostPersist
import jakarta.persistence.Table
import jakarta.persistence.Transient
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes
import org.springframework.data.domain.Persistable
import java.time.Instant

/**
 * 수집 대상 플레이어(`stats_player`)의 최신 프로필. 키는 풀 테이블의 ID 이고 줄마다 직접 넣는다. 지우지 않고 덮어쓴다.
 */
@Entity
@Table(
    name = "collection_player_snapshot",
    indexes = [
        Index(name = "ix_collection_player_snapshot__received_at", columnList = "received_at, collection_player_id"),
    ],
)
class CollectionPlayerSnapshotEntity(
    @Id
    @Column(name = "collection_player_id", nullable = false)
    val collectionPlayerId: Long,
    receivedAt: Instant,
    result: CollectionPlayerSnapshotResult,
    profile: CollectionPlayerSnapshotProfileEmbeddable?,
    brawlers: List<CollectionPlayerSnapshotBrawler>?,
) : BaseTimeEntity(),
    Persistable<Long> {
    @Column(name = "received_at", nullable = false)
    var receivedAt: Instant = receivedAt
        protected set

    @Enumerated(EnumType.STRING)
    @Column(name = "result", length = 25, nullable = false)
    var result: CollectionPlayerSnapshotResult = result
        protected set

    @Embedded
    var profile: CollectionPlayerSnapshotProfileEmbeddable? = profile
        protected set

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "brawlers", nullable = true)
    var brawlers: List<CollectionPlayerSnapshotBrawler>? = brawlers
        protected set

    @Transient
    private var persisted = false

    override fun getId(): Long = collectionPlayerId

    override fun isNew(): Boolean = !persisted

    @PostLoad
    @PostPersist
    fun markPersisted() {
        persisted = true
    }

    fun updateFound(
        profile: CollectionPlayerSnapshotProfileEmbeddable,
        brawlers: List<CollectionPlayerSnapshotBrawler>,
        receivedAt: Instant,
    ) {
        this.result = CollectionPlayerSnapshotResult.FOUND
        this.profile = profile
        this.brawlers = brawlers
        this.receivedAt = receivedAt
    }

    fun markNotFound(receivedAt: Instant) {
        this.result = CollectionPlayerSnapshotResult.NOT_FOUND
        this.receivedAt = receivedAt
    }

    companion object {
        fun found(
            collectionPlayerId: Long,
            profile: CollectionPlayerSnapshotProfileEmbeddable,
            brawlers: List<CollectionPlayerSnapshotBrawler>,
            receivedAt: Instant,
        ) = CollectionPlayerSnapshotEntity(
            collectionPlayerId = collectionPlayerId,
            receivedAt = receivedAt,
            result = CollectionPlayerSnapshotResult.FOUND,
            profile = profile,
            brawlers = brawlers,
        )

        fun notFound(
            collectionPlayerId: Long,
            receivedAt: Instant,
        ) = CollectionPlayerSnapshotEntity(
            collectionPlayerId = collectionPlayerId,
            receivedAt = receivedAt,
            result = CollectionPlayerSnapshotResult.NOT_FOUND,
            profile = null,
            brawlers = null,
        )
    }
}
