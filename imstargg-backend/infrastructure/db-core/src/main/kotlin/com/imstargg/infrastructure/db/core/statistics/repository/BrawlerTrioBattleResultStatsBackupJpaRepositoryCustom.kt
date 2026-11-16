package com.imstargg.infrastructure.db.core.statistics.repository

import com.imstargg.core.enums.StatsTierRange
import java.time.LocalDate

interface BrawlerTrioBattleResultStatsBackupJpaRepositoryCustom {
    /**
     * 브롤러가 brawler1·brawler2·brawler3 어느 위치든 그 브롤러가 낀 모든 조합을, 기간 안 버킷을 합산해 돌려준다.
     */
    fun findAllByBrawler(
        brawlerBrawlStarsId: Long,
        tierRange: StatsTierRange,
        startDate: LocalDate,
        endDate: LocalDate,
    ): List<BrawlerTrioResultProjection>

    /**
     * 기간 안 모든 조합의 total_count 합. 행이 없으면 0.
     */
    fun sumTotalCount(
        tierRange: StatsTierRange,
        startDate: LocalDate,
        endDate: LocalDate,
    ): Long
}
