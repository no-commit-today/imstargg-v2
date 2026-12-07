package com.imstargg.api.statistics.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.domain.BrawlerRankCount
import com.imstargg.api.statistics.domain.BrawlerRankStatistics
import com.imstargg.api.statistics.domain.RankCount
import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerBattleRankStatsJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
@Transactional(readOnly = true)
class BattleRankStatisticsRepository(
    private val rankJpaRepository: BrawlerBattleRankStatsJpaRepository,
) {
    /** 순위별 횟수(0번이 1위)는 1위부터 10위까지 0 인 순위도 키로 남긴다. 패치 전환 전과 같은 맵이다. */
    fun findBrawlerRankStatistics(
        eventId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerRankStatistics {
        val counts =
            rankJpaRepository
                .findAllByBrawlStarsPatchIdAndTierRangeAndEventBrawlStarsId(
                    brawlStarsPatchId = patchId,
                    tierRange = tierRange,
                    eventBrawlStarsId = eventId.value,
                ).map { entity ->
                    BrawlerRankCount(
                        brawlerId = BrawlStarsId(entity.brawlerBrawlStarsId),
                        rankCount =
                            RankCount(
                                counts = entity.rankCounts().mapIndexed { index, count -> (index + 1) to count }.toMap(),
                            ),
                    )
                }
        return BrawlerRankStatistics.create(counts)
    }
}
