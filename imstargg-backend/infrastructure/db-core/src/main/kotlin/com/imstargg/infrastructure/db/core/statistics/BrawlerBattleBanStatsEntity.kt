package com.imstargg.infrastructure.db.core.statistics

import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import jakarta.persistence.UniqueConstraint

/**
 * 경쟁전 밴 통계의 밴된 브롤러 단위 집계. 패치마다 키별 한 줄이다. 경쟁전 구간만 있다.
 *
 * ## 한 줄의 키
 * 패치 × 티어 구간 × 이벤트 × 밴된 브롤러.
 *
 * ## 두 값
 * - [battleCount]: 그 브롤러가 밴된 밴 전투 수. 두 팀이 같은 브롤러를 밴해도 전투당 1 이다.
 * - [totalCount]: 그 브롤러를 밴한 슬롯 수. 범위의 밴 전투 수는 이 값의 합 ÷ 6 이다.
 *
 * 잡이 SQL 로 직접 쓴다.
 */
@Entity
@Table(
    name = "brawler_battle_ban_stats",
    uniqueConstraints = [
        UniqueConstraint(
            name = "uk_brawler_battle_ban_stats__1",
            columnNames = [
                "brawlstars_patch_id",
                "tier_range",
                "event_brawlstars_id",
                "brawler_brawlstars_id",
            ],
        ),
    ],
)
class BrawlerBattleBanStatsEntity(
    @Column(name = "brawlstars_patch_id", updatable = false, nullable = false)
    val brawlStarsPatchId: Long,
    @Enumerated(EnumType.STRING)
    @Column(name = "tier_range", columnDefinition = "varchar(45)", updatable = false, nullable = false)
    val tierRange: StatsTierRange,
    @Column(name = "event_brawlstars_id", updatable = false, nullable = false)
    val eventBrawlStarsId: Long,
    @Column(name = "brawler_brawlstars_id", updatable = false, nullable = false)
    val brawlerBrawlStarsId: Long,
    @Column(name = "battle_count", nullable = false)
    val battleCount: Long,
    @Column(name = "total_count", nullable = false)
    val totalCount: Long,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "brawler_battle_ban_stats_id", nullable = false)
    val id: Long? = null

    init {
        require(battleCount in 1..totalCount) {
            "밴된 전투 수는 1 이상, 슬롯 수 이하여야 한다. battleCount=$battleCount, totalCount=$totalCount"
        }
    }
}
