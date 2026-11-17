package com.imstargg.infrastructure.db.core.statistics.repository

import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.statistics.QBrawlerBattleResultStatsEntity.Companion.brawlerBattleResultStatsEntity
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManager

internal class BrawlerBattleResultStatsJpaRepositoryCustomImpl(
    entityManager: EntityManager,
) : BrawlerBattleResultStatsJpaRepositoryCustom {
    private val queryFactory = JPAQueryFactory(entityManager)

    /** 패치마다 키(이벤트 × 브롤러)별로 한 줄이라 합산하지 않는다. */
    override fun findAllByPatch(
        brawlStarsPatchId: Long,
        tierRange: StatsTierRange,
        eventBrawlStarsId: Long?,
    ): List<BrawlerEventResultProjection> =
        queryFactory
            .select(
                brawlerBattleResultStatsEntity.eventBrawlStarsId,
                brawlerBattleResultStatsEntity.brawlerBrawlStarsId,
                brawlerBattleResultStatsEntity.resultCount.victoryCount,
                brawlerBattleResultStatsEntity.resultCount.defeatCount,
                brawlerBattleResultStatsEntity.resultCount.drawCount,
                brawlerBattleResultStatsEntity.starPlayerCount,
            ).from(brawlerBattleResultStatsEntity)
            .where(
                brawlerBattleResultStatsEntity.brawlStarsPatchId.eq(brawlStarsPatchId),
                brawlerBattleResultStatsEntity.tierRange.eq(tierRange),
                eventBrawlStarsId?.let { brawlerBattleResultStatsEntity.eventBrawlStarsId.eq(it) },
            ).fetch()
            .map { tuple ->
                BrawlerEventResultProjection(
                    eventBrawlStarsId = tuple.get(0, Long::class.javaObjectType)!!,
                    brawlerBrawlStarsId = tuple.get(1, Long::class.javaObjectType)!!,
                    victoryCount = tuple.get(2, Long::class.javaObjectType)!!,
                    defeatCount = tuple.get(3, Long::class.javaObjectType)!!,
                    drawCount = tuple.get(4, Long::class.javaObjectType)!!,
                    starPlayerCount = tuple.get(5, Long::class.javaObjectType)!!,
                )
            }
}
