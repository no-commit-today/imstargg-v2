package com.imstargg.infrastructure.db.core.brawlstars.collection

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.Table
import java.time.Instant

@Entity
@Table(
    name = "stats_rank_battle",
    indexes = [
        Index(
            name = "uk_stats_rank_battle__battle_date_battle_key",
            columnList = "battle_date, battle_key",
            unique = true,
        ),
        Index(
            name = "ix_stats_rank_battle__battle_date_event",
            columnList = "battle_date, event_brawlstars_id",
        ),
    ],
)
class CollectionRankBattleEntity(
    battleKey: String,
    battleAt: Instant,
    eventBrawlStarsId: Long,
    eventModeBrawlStarsId: Long,
    eventMap: String,
    mode: String,
    type: String,
    playerBrawlStarsTag: String,
    teams: List<List<CollectionBattleEntityTeamPlayer>>?,
    @Column(name = "battle_rank", updatable = false, nullable = false)
    val battleRank: Int,
    eventMode: String = "",
    trophyChange: Int = 0,
) : BaseCollectionBattleEntity(
        battleKey = battleKey,
        battleAt = battleAt,
        eventBrawlStarsId = eventBrawlStarsId,
        eventModeBrawlStarsId = eventModeBrawlStarsId,
        eventMap = eventMap,
        mode = mode,
        type = type,
        playerBrawlStarsTag = playerBrawlStarsTag,
        teams = teams,
        eventMode = eventMode,
        trophyChange = trophyChange,
    ) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "stats_rank_battle_id", nullable = false)
    val id: Long? = null
}
