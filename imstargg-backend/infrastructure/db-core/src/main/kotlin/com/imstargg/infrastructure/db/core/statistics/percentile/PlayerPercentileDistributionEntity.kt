package com.imstargg.infrastructure.db.core.statistics.percentile

import com.imstargg.core.enums.PlayerPercentileMetric
import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.SequenceGenerator
import jakarta.persistence.Table
import jakarta.persistence.UniqueConstraint
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

/**
 * 세대마다 지표 · 브롤러 한 줄. `counts` 는 값 → 계정 수다. 브롤러 지표가 아니면 브롤러 ID 는 0 이다. 외래 키를 걸지 않는다.
 *
 * `denominator` 와 `counts` 는 가중한 계정 수(추정한 풀의 계정 수)다. `sampleCount` 는 가중 전, 이 분포에 든 표본의 계정 수다.
 * `sampleCount` 가 null 인 줄은 이 열이 생기기 전의 세대라 분모가 곧 표본의 계정 수다.
 */
@Entity
@Table(
    name = "player_percentile_distribution",
    uniqueConstraints = [
        UniqueConstraint(
            name = "uk_player_percentile_distribution__1",
            columnNames = ["player_percentile_generation_id", "metric", "brawler_brawlstars_id"],
        ),
    ],
)
class PlayerPercentileDistributionEntity(
    @Column(name = "player_percentile_generation_id", updatable = false, nullable = false)
    val generationId: Long,
    @Enumerated(EnumType.STRING)
    @Column(name = "metric", length = 25, updatable = false, nullable = false)
    val metric: PlayerPercentileMetric,
    @Column(name = "brawler_brawlstars_id", updatable = false, nullable = false)
    val brawlerBrawlStarsId: Long,
    @Column(name = "denominator", updatable = false, nullable = false)
    val denominator: Long,
    @Column(name = "sample_count", updatable = false, nullable = true)
    val sampleCount: Long?,
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "counts", updatable = false, nullable = false)
    val counts: Map<Int, Long>,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "playerPercentileDistributionSeq")
    @SequenceGenerator(
        name = "playerPercentileDistributionSeq",
        sequenceName = "player_percentile_distribution_seq",
        allocationSize = 100,
    )
    @Column(name = "player_percentile_distribution_id", nullable = false)
    val id: Long? = null
}
