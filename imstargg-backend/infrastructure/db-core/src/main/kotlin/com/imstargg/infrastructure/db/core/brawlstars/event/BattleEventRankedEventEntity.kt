package com.imstargg.infrastructure.db.core.brawlstars.event

import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.Table

@Entity
@Table(
    name = "battle_event_ranked_event",
    indexes = [
        Index(
            name = "uk_battle_event_ranked_event__1",
            columnList = "ranked_season_id, event_brawlstars_id",
            unique = true,
        ),
    ],
)
class BattleEventRankedEventEntity(
    @Column(name = "ranked_season_id", updatable = false, nullable = false)
    val rankedSeasonId: Int,
    @Column(name = "event_brawlstars_id", updatable = false, nullable = false)
    val eventBrawlStarsId: Long,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "battle_event_ranked_event_id")
    val id: Long? = null
}
