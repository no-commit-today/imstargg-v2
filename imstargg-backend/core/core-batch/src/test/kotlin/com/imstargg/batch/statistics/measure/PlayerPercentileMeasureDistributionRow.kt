package com.imstargg.batch.statistics.measure

/**
 * 분포 대역 테이블의 한 줄. [countsJson] 은 "값 → 계정 수" 묶음을 Jackson 2 로 만든 JSON 이다.
 *
 * @property brawlerBrawlStarsId 브롤러 지표가 아니면 0.
 */
class PlayerPercentileMeasureDistributionRow(
    val metric: String,
    val brawlerBrawlStarsId: Long,
    val denominator: Long,
    val countsJson: String,
)
