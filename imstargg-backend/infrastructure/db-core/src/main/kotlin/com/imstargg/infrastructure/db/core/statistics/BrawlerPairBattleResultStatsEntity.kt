package com.imstargg.infrastructure.db.core.statistics

import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Embedded
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import jakarta.persistence.UniqueConstraint

/**
 * 같은 팀 브롤러 2인 조합의 승/패/무 통계. 패치마다 키별 한 줄이다.
 *
 * ## 한 줄의 키
 * 패치 × 티어 구간 × 브롤러(X) × 짝.
 *
 * ## 한 줄의 뜻
 * (패치, 티어 구간)에서 X 가 이 짝과 한 팀이었던 전투의 승·패·무. 티어 구간은 X 본인 trophies 로 정한다.
 * 2인 조합 하나는 방향이 다른 두 줄(`(X, 짝)`, `(짝, X)`)이다. 상위 티어에서는 방향마다 값이 다르다.
 * 짝은 X 자신일 수 없다.
 *
 * ## 인덱스
 * 유니크가 (패치, 티어 구간, X)로 시작해 "X 의 줄" 조회를 겸하므로 조회 인덱스를 따로 두지 않는다.
 *
 * ## 조합당 한 줄에서 바꾼 이유
 * 예전에는 조합을 `brawler1 < brawler2` 로 정렬한 한 줄로 두고, 티어를 멤버 중 최저 trophies 로 정했으며, 둘째 자리에도 인덱스를 두었다.
 * 전체 조합 순위를 없애 조합은 브롤러 상세에서 그 브롤러의 것만 보이고, 상위 티어는 X 본인 트로피로 본다.
 * 그래서 X 기준 줄로 바꿨다(`docs/superpowers/specs/2026-11-16-patch-statistics-switch-design.md` 결정 4·5·6).
 *
 * 잡이 SQL 로 직접 쓴다.
 */
@Entity
@Table(
    name = "brawler_pair_battle_result_stats",
    uniqueConstraints = [
        UniqueConstraint(
            name = "uk_brawler_pair_battle_result_stats__1",
            columnNames = [
                "brawlstars_patch_id",
                "tier_range",
                "brawler_brawlstars_id",
                "pair_brawler_brawlstars_id",
            ],
        ),
    ],
)
class BrawlerPairBattleResultStatsEntity(
    @Column(name = "brawlstars_patch_id", updatable = false, nullable = false)
    val brawlStarsPatchId: Long,
    @Enumerated(EnumType.STRING)
    @Column(name = "tier_range", columnDefinition = "varchar(45)", updatable = false, nullable = false)
    val tierRange: StatsTierRange,
    @Column(name = "brawler_brawlstars_id", updatable = false, nullable = false)
    val brawlerBrawlStarsId: Long,
    @Column(name = "pair_brawler_brawlstars_id", updatable = false, nullable = false)
    val pairBrawlerBrawlStarsId: Long,
    @Embedded
    val resultCount: ResultCountEmbeddable,
) : BaseTimeEntity() {
    init {
        require(brawlerBrawlStarsId != pairBrawlerBrawlStarsId) {
            "pairBrawlerBrawlStarsId($pairBrawlerBrawlStarsId)는 brawlerBrawlStarsId($brawlerBrawlStarsId)와 달라야 합니다."
        }
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "brawler_pair_battle_result_stats_id", nullable = false)
    val id: Long? = null
}
