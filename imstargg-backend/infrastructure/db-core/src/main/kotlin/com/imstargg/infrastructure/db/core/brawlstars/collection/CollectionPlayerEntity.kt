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
import org.hibernate.annotations.DynamicUpdate

/**
 * 수집 대상 플레이어. `statsTarget` 은 통계 수집에 쓰는 줄의 표시이고, 켜기만 하고 끄지 않는다.
 *
 * 워커의 404 처리와 배치의 표시 켜기가 서로의 열을 다시 쓰지 않게 바뀐 열만 UPDATE 에 싣는다(`@DynamicUpdate`).
 * 이는 영속 상태의 엔티티를 고칠 때만 지켜진다. 분리된 엔티티를 `save` · `merge` 하면 모든 열을 다시 쓰므로 그렇게 쓰지 않는다.
 */
@Entity
@DynamicUpdate
@Table(
    name = "stats_player",
    indexes = [
        Index(name = "uk_stats_player__brawlstars_tag", columnList = "brawlstars_tag", unique = true),
    ],
)
class CollectionPlayerEntity(
    @Column(name = "brawlstars_tag", length = 45, updatable = false, nullable = false)
    val brawlStarsTag: String,
    statsTarget: Boolean,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "stats_player_id", nullable = false)
    val id: Long? = null

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 25, nullable = false)
    var status: CollectionPlayerStatus = CollectionPlayerStatus.ACTIVE
        protected set

    @Column(name = "statistics_target", nullable = false)
    var statsTarget: Boolean = statsTarget
        protected set

    fun markBattleLogUnavailable() {
        status = CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE
    }

    fun markStatsTarget() {
        statsTarget = true
    }
}
