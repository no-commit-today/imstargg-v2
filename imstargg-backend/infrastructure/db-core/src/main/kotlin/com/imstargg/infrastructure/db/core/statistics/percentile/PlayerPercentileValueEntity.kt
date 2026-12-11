package com.imstargg.infrastructure.db.core.statistics.percentile

import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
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
 * 백분위에 쓰는 값. 수집 대상 플레이어마다 한 줄이고 키는 `stats_player` 의 ID 이며 줄마다 직접 넣는다. 지우지 않고 덮어쓴다.
 * 트로피 묶음은 가진 브롤러만 키가 있고, 가진 채 0 인 브롤러는 0 이다.
 */
@Entity
@Table(
    name = "player_percentile_value",
    indexes = [
        Index(name = "ix_player_percentile_value__received_at", columnList = "received_at, collection_player_id"),
    ],
)
class PlayerPercentileValueEntity(
    @Id
    @Column(name = "collection_player_id", nullable = false)
    val collectionPlayerId: Long,
    receivedAt: Instant,
    result: CollectionPlayerSnapshotResult,
    trophies: Int?,
    highestTrophies: Int?,
    expLevel: Int?,
    brawlerCount: Int?,
    victories3vs3: Int?,
    victoriesSolo: Int?,
    victoriesDuo: Int?,
    rankedSeasonId: Int?,
    rankedRank: Int?,
    rankedElo: Int?,
    highestSeasonRankedElo: Int?,
    brawlerTrophies: Map<Long, Int>?,
) : BaseTimeEntity(),
    Persistable<Long> {
    @Column(name = "received_at", nullable = false)
    var receivedAt: Instant = receivedAt
        protected set

    @Enumerated(EnumType.STRING)
    @Column(name = "result", length = 25, nullable = false)
    var result: CollectionPlayerSnapshotResult = result
        protected set

    @Column(name = "trophies")
    var trophies: Int? = trophies
        protected set

    @Column(name = "highest_trophies")
    var highestTrophies: Int? = highestTrophies
        protected set

    @Column(name = "exp_level")
    var expLevel: Int? = expLevel
        protected set

    @Column(name = "brawler_count")
    var brawlerCount: Int? = brawlerCount
        protected set

    @Column(name = "victories_3vs3")
    var victories3vs3: Int? = victories3vs3
        protected set

    @Column(name = "victories_solo")
    var victoriesSolo: Int? = victoriesSolo
        protected set

    @Column(name = "victories_duo")
    var victoriesDuo: Int? = victoriesDuo
        protected set

    @Column(name = "ranked_season_id")
    var rankedSeasonId: Int? = rankedSeasonId
        protected set

    @Column(name = "ranked_rank")
    var rankedRank: Int? = rankedRank
        protected set

    @Column(name = "ranked_elo")
    var rankedElo: Int? = rankedElo
        protected set

    @Column(name = "highest_season_ranked_elo")
    var highestSeasonRankedElo: Int? = highestSeasonRankedElo
        protected set

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "brawler_trophies")
    var brawlerTrophies: Map<Long, Int>? = brawlerTrophies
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

    /** 키(`collectionPlayerId`)를 뺀 모든 값을 통째로 덮어쓴다. */
    fun update(values: PlayerPercentileValueRow) {
        this.receivedAt = values.receivedAt
        this.result = values.result
        this.trophies = values.trophies
        this.highestTrophies = values.highestTrophies
        this.expLevel = values.expLevel
        this.brawlerCount = values.brawlerCount
        this.victories3vs3 = values.victories3vs3
        this.victoriesSolo = values.victoriesSolo
        this.victoriesDuo = values.victoriesDuo
        this.rankedSeasonId = values.rankedSeasonId
        this.rankedRank = values.rankedRank
        this.rankedElo = values.rankedElo
        this.highestSeasonRankedElo = values.highestSeasonRankedElo
        this.brawlerTrophies = values.brawlerTrophies
    }

    companion object {
        fun from(values: PlayerPercentileValueRow) =
            PlayerPercentileValueEntity(
                collectionPlayerId = values.collectionPlayerId,
                receivedAt = values.receivedAt,
                result = values.result,
                trophies = values.trophies,
                highestTrophies = values.highestTrophies,
                expLevel = values.expLevel,
                brawlerCount = values.brawlerCount,
                victories3vs3 = values.victories3vs3,
                victoriesSolo = values.victoriesSolo,
                victoriesDuo = values.victoriesDuo,
                rankedSeasonId = values.rankedSeasonId,
                rankedRank = values.rankedRank,
                rankedElo = values.rankedElo,
                highestSeasonRankedElo = values.highestSeasonRankedElo,
                brawlerTrophies = values.brawlerTrophies,
            )
    }
}
