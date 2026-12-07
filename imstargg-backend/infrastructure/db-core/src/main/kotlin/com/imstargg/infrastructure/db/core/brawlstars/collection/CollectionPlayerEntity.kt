package com.imstargg.infrastructure.db.core.brawlstars.collection

import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.Table

@Entity
@Table(
    name = "stats_player",
    indexes = [
        Index(name = "uk_stats_player__brawlstars_tag", columnList = "brawlstars_tag", unique = true),
    ],
)
class CollectionPlayerEntity(
    @Column(name = "brawlstars_tag", length = 45, updatable = false, nullable = false)
    val brawlStarsTag: String,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "stats_player_id", nullable = false)
    val id: Long? = null

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 25, nullable = false)
    var status: CollectionPlayerStatus = CollectionPlayerStatus.ACTIVE
        protected set

    fun markBattleLogUnavailable() {
        status = CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE
    }

    companion object {
        fun from(teamPlayer: CollectionBattleEntityTeamPlayer) =
            CollectionPlayerEntity(
                brawlStarsTag = teamPlayer.brawlStarsTag,
            )
    }
}
