package com.imstargg.api.statistics.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.domain.BrawlerBanCount
import com.imstargg.api.statistics.domain.BrawlerEnemyResultCount
import com.imstargg.api.statistics.domain.BrawlerEnemyResultStats
import com.imstargg.api.statistics.domain.BrawlerEventResultCount
import com.imstargg.api.statistics.domain.BrawlerEventResultStats
import com.imstargg.api.statistics.domain.BrawlerPairResultCount
import com.imstargg.api.statistics.domain.BrawlerPairResultStats
import com.imstargg.api.statistics.domain.BrawlerResultStats
import com.imstargg.api.statistics.domain.BrawlerTrioResultCount
import com.imstargg.api.statistics.domain.BrawlerTrioResultStats
import com.imstargg.api.statistics.domain.ResultCount
import com.imstargg.api.statistics.implement.jpa.toResultCount
import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerBattleBanStatsJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerBattleResultStatsJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerEnemyBattleResultStatsJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerPairBattleResultStatsJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerTrioBattleResultStatsJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

/** 패치마다 키별 한 줄이라 줄을 합산하지 않고 도메인 타입으로 옮기기만 한다. */
@Repository
@Transactional(readOnly = true)
class BattleResultStatsRepository(
    private val battleResultJpaRepository: BrawlerBattleResultStatsJpaRepository,
    private val enemyBattleResultJpaRepository: BrawlerEnemyBattleResultStatsJpaRepository,
    private val pairBattleResultJpaRepository: BrawlerPairBattleResultStatsJpaRepository,
    private val trioBattleResultJpaRepository: BrawlerTrioBattleResultStatsJpaRepository,
    private val banJpaRepository: BrawlerBattleBanStatsJpaRepository,
) {
    fun findBrawlerResultStats(
        eventId: BrawlStarsId?,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerResultStats {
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
        // 픽 줄이 없으면 항목이 없어 밴률을 붙일 곳도 없다
        val banCounts =
            if (rows.isEmpty()) emptyList() else findBanCounts(eventId = eventId, tierRange = tierRange, patchId = patchId)
        return BrawlerResultStats.create(rows = rows, banCounts = banCounts)
    }

    /** 밴은 경쟁전에만 있어 트로피 구간이면 읽지 않는다. 밴률의 분모가 범위의 줄 전부에서 나오므로 브롤러로 거르지 않는다. */
    private fun findBanCounts(
        eventId: BrawlStarsId?,
        tierRange: StatsTierRange,
        patchId: Long,
    ): List<BrawlerBanCount> {
        if (!tierRange.isRanked()) return emptyList()
        val entities =
            if (eventId == null) {
                banJpaRepository.findAllByBrawlStarsPatchIdAndTierRange(
                    brawlStarsPatchId = patchId,
                    tierRange = tierRange,
                )
            } else {
                banJpaRepository.findAllByBrawlStarsPatchIdAndTierRangeAndEventBrawlStarsId(
                    brawlStarsPatchId = patchId,
                    tierRange = tierRange,
                    eventBrawlStarsId = eventId.value,
                )
            }
        return entities.map { entity ->
            BrawlerBanCount(
                brawlerId = BrawlStarsId(entity.brawlerBrawlStarsId),
                battleCount = entity.battleCount,
                totalCount = entity.totalCount,
            )
        }
    }

    fun findBrawlerEventResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerEventResultStats {
        val counts: List<BrawlerEventResultCount> =
            battleResultJpaRepository
                .findAllByBrawlStarsPatchIdAndTierRangeAndBrawlerBrawlStarsId(
                    brawlStarsPatchId = patchId,
                    tierRange = tierRange,
                    brawlerBrawlStarsId = brawlerId.value,
                ).map { entity ->
                    BrawlerEventResultCount(
                        eventId = BrawlStarsId(entity.eventBrawlStarsId),
                        brawlerId = BrawlStarsId(entity.brawlerBrawlStarsId),
                        resultCount = entity.resultCount.toResultCount(),
                        starPlayerCount = entity.starPlayerCount,
                    )
                }
        return BrawlerEventResultStats.create(counts)
    }

    fun findBrawlerPairResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerPairResultStats {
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
        return BrawlerPairResultStats.create(counts)
    }

    fun findBrawlerTrioResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerTrioResultStats {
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
        return BrawlerTrioResultStats.create(counts)
    }

    fun findBrawlerEnemyResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerEnemyResultStats {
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
        return BrawlerEnemyResultStats.create(counts = counts)
    }
}
