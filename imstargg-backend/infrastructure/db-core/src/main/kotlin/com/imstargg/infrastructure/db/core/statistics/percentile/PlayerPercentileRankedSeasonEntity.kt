package com.imstargg.infrastructure.db.core.statistics.percentile

import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.PostLoad
import jakarta.persistence.PostPersist
import jakarta.persistence.Table
import jakarta.persistence.Transient
import org.springframework.data.domain.Persistable
import java.time.Instant

/**
 * 경쟁전 시즌이 처음 보인 때. 시즌마다 한 줄이고 고치지 않는다.
 * 기록이 하나도 없던 첫 실행에서 본 시즌은 처음 보인 때가 null 이다.
 */
@Entity
@Table(name = "player_percentile_ranked_season")
class PlayerPercentileRankedSeasonEntity(
    @Id
    @Column(name = "ranked_season_id", nullable = false)
    val rankedSeasonId: Int,
    @Column(name = "first_seen_at", updatable = false)
    val firstSeenAt: Instant?,
) : BaseTimeEntity(),
    Persistable<Int> {
    @Transient
    private var persisted = false

    override fun getId(): Int = rankedSeasonId

    override fun isNew(): Boolean = !persisted

    @PostLoad
    @PostPersist
    fun markPersisted() {
        persisted = true
    }
}
