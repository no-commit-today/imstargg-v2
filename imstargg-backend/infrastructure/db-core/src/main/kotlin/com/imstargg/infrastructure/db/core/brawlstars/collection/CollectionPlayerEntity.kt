package com.imstargg.infrastructure.db.core.brawlstars.collection

import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.Table

/**
 * 수집 대상 플레이어. `statsTarget` 은 통계 수집에 쓰는 줄의 표시이고, 켜기만 하고 끄지 않는다.
 *
 * 전투 기록을 볼 수 없는(battlelog 404) 플레이어를 가리는 상태는 두지 않는다. 쉬는 계정에도 오는 응답이라 다시 보일 수 있다.
 */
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
    statsTarget: Boolean,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "stats_player_id", nullable = false)
    val id: Long? = null

    @Column(name = "statistics_target", nullable = false)
    var statsTarget: Boolean = statsTarget
        protected set

    fun markStatsTarget() {
        statsTarget = true
    }
}
