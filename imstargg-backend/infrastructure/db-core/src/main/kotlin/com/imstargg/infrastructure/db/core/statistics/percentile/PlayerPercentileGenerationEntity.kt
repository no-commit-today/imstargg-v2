package com.imstargg.infrastructure.db.core.statistics.percentile

import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import java.time.Instant

/**
 * 백분위 분포의 세대. 한 번의 다시 세기가 낸 한 벌이다. 번호는 기준 시각과 따로다.
 * 가장 새 세대는 기준 시각이 가장 늦은 것(같으면 번호가 큰 것)이다. 현재 시즌이 없으면 경쟁전 시즌과 창은 null 이다.
 */
@Entity
@Table(name = "player_percentile_generation")
class PlayerPercentileGenerationEntity(
    @Column(name = "reference_at", updatable = false, nullable = false)
    val referenceAt: Instant,
    @Column(name = "trophy_window_hours", updatable = false, nullable = false)
    val trophyWindowHours: Int,
    @Column(name = "ranked_season_id", updatable = false)
    val rankedSeasonId: Int?,
    @Column(name = "ranked_window_hours", updatable = false)
    val rankedWindowHours: Int?,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "player_percentile_generation_id", nullable = false)
    val id: Long? = null
}
