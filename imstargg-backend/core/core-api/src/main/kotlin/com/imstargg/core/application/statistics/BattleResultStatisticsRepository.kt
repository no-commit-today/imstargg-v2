package com.imstargg.core.application.statistics

import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.core.domain.statistics.BrawlerEnemyResultCount
import com.imstargg.core.domain.statistics.BrawlerEnemyResultStatistics
import com.imstargg.core.domain.statistics.BrawlerEventResultCount
import com.imstargg.core.domain.statistics.BrawlerPairResultCount
import com.imstargg.core.domain.statistics.BrawlerPairResultStatistics
import com.imstargg.core.domain.statistics.BrawlerResultStatistics
import com.imstargg.core.domain.statistics.BrawlerTrioResultCount
import com.imstargg.core.domain.statistics.BrawlerTrioResultStatistics
import com.imstargg.core.domain.statistics.ResultCount
import com.imstargg.core.enums.StatsTierRange
import com.imstargg.core.infrastructure.jpa.toResultCount
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerBattleResultStatsJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerEnemyBattleResultStatsJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerPairBattleResultStatsJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerTrioBattleResultStatsJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

/** 패치마다 키별 한 줄이라 줄을 합산하지 않고 도메인 타입으로 옮기기만 한다. */
@Repository
@Transactional(readOnly = true)
class BattleResultStatisticsRepository(
    private val battleResultJpaRepository: BrawlerBattleResultStatsJpaRepository,
    private val enemyBattleResultJpaRepository: BrawlerEnemyBattleResultStatsJpaRepository,
    private val pairBattleResultJpaRepository: BrawlerPairBattleResultStatsJpaRepository,
    private val trioBattleResultJpaRepository: BrawlerTrioBattleResultStatsJpaRepository,
) {
    fun findBrawlerResultStatistics(
        eventId: BrawlStarsId?,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerResultStatistics {
        val rows: List<BrawlerEventResultCount> =
            battleResultJpaRepository
                .findAllByPatch(
                    brawlStarsPatchId = patchId,
                    tierRange = tierRange,
                    eventBrawlStarsId = eventId?.value,
                ).map { projection ->
                    BrawlerEventResultCount(
                        eventId = BrawlStarsId(projection.eventBrawlStarsId),
                        brawlerId = BrawlStarsId(projection.brawlerBrawlStarsId),
                        resultCount =
                            ResultCount(
                                victoryCount = projection.victoryCount,
                                defeatCount = projection.defeatCount,
                                drawCount = projection.drawCount,
                            ),
                        starPlayerCount = projection.starPlayerCount,
                    )
                }
        return BrawlerResultStatistics.create(rows = rows)
    }

    fun findBrawlerPairResultStatistics(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerPairResultStatistics {
        val counts: List<BrawlerPairResultCount> =
            pairBattleResultJpaRepository
                .findAllByBrawlStarsPatchIdAndTierRangeAndBrawlerBrawlStarsId(
                    brawlStarsPatchId = patchId,
                    tierRange = tierRange,
                    brawlerBrawlStarsId = brawlerId.value,
                ).map { entity ->
                    BrawlerPairResultCount(
                        brawlerId = BrawlStarsId(entity.brawlerBrawlStarsId),
                        pairBrawlerId = BrawlStarsId(entity.pairBrawlerBrawlStarsId),
                        resultCount = entity.resultCount.toResultCount(),
                    )
                }
        return BrawlerPairResultStatistics.create(counts)
    }

    fun findBrawlerTrioResultStatistics(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerTrioResultStatistics {
        val counts: List<BrawlerTrioResultCount> =
            trioBattleResultJpaRepository
                .findAllByBrawlStarsPatchIdAndTierRangeAndBrawlerBrawlStarsId(
                    brawlStarsPatchId = patchId,
                    tierRange = tierRange,
                    brawlerBrawlStarsId = brawlerId.value,
                ).map { entity ->
                    BrawlerTrioResultCount(
                        brawlerId = BrawlStarsId(entity.brawlerBrawlStarsId),
                        pairBrawler1Id = BrawlStarsId(entity.pairBrawler1BrawlStarsId),
                        pairBrawler2Id = BrawlStarsId(entity.pairBrawler2BrawlStarsId),
                        resultCount = entity.resultCount.toResultCount(),
                    )
                }
        return BrawlerTrioResultStatistics.create(counts)
    }

    fun findBrawlerEnemyResultStatistics(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerEnemyResultStatistics {
        val counts: List<BrawlerEnemyResultCount> =
            enemyBattleResultJpaRepository
                .findAllByBrawlStarsPatchIdAndTierRangeAndBrawlerBrawlStarsId(
                    brawlStarsPatchId = patchId,
                    tierRange = tierRange,
                    brawlerBrawlStarsId = brawlerId.value,
                ).map { entity ->
                    BrawlerEnemyResultCount(
                        brawlerId = BrawlStarsId(entity.brawlerBrawlStarsId),
                        enemyBrawlerId = BrawlStarsId(entity.enemyBrawlerBrawlStarsId),
                        resultCount = entity.resultCount.toResultCount(),
                    )
                }
        return BrawlerEnemyResultStatistics.create(counts = counts)
    }
}
