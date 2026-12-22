package com.imstargg.infrastructure.db.core.statistics.percentile.repository

import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow
import com.imstargg.infrastructure.db.core.statistics.percentile.QPlayerPercentileValueEntity.Companion.playerPercentileValueEntity
import com.querydsl.core.types.Projections
import com.querydsl.core.types.dsl.Expressions
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManager
import java.time.Instant

internal class PlayerPercentileValueJpaRepositoryCustomImpl(
    entityManager: EntityManager,
) : PlayerPercentileValueJpaRepositoryCustom {
    private val queryFactory = JPAQueryFactory(entityManager)

    /**
     * 조건을 `received_at >= t and (received_at > t or id > i)` 로 쓴다. 앞의 `>=` 가 `(received_at, id)` 인덱스의 범위 시작이 되어
     * 쪽이 뒤로 가도 인덱스 앞부분을 다시 훑지 않는다.
     */
    override fun findAllRowsAfter(
        receivedAt: Instant,
        collectionPlayerId: Long,
        limit: Long,
    ): List<PlayerPercentileValueRow> =
        queryFactory
            .select(
                Projections.constructor(
                    PlayerPercentileValueRow::class.java,
                    playerPercentileValueEntity.collectionPlayerId,
                    playerPercentileValueEntity.receivedAt,
                    playerPercentileValueEntity.result,
                    playerPercentileValueEntity.trophies,
                    playerPercentileValueEntity.highestTrophies,
                    playerPercentileValueEntity.expLevel,
                    playerPercentileValueEntity.brawlerCount,
                    playerPercentileValueEntity.victories3vs3,
                    playerPercentileValueEntity.victoriesSolo,
                    playerPercentileValueEntity.victoriesDuo,
                    playerPercentileValueEntity.rankedSeasonId,
                    playerPercentileValueEntity.rankedRank,
                    playerPercentileValueEntity.rankedElo,
                    playerPercentileValueEntity.highestSeasonRankedElo,
                    playerPercentileValueEntity.brawlerTrophies,
                ),
            ).from(playerPercentileValueEntity)
            .where(
                playerPercentileValueEntity.receivedAt.goe(receivedAt),
                playerPercentileValueEntity.receivedAt
                    .gt(receivedAt)
                    .or(playerPercentileValueEntity.collectionPlayerId.gt(collectionPlayerId)),
            ).orderBy(
                playerPercentileValueEntity.receivedAt.asc(),
                playerPercentileValueEntity.collectionPlayerId.asc(),
            ).limit(limit)
            .fetch()

    /**
     * 층의 크기는 식에 상수로 박는다. 바인드 변수로 넘기면 `select` 와 `group by` 의 매개변수가 서로 다른 것으로 보여
     * PostgreSQL 이 거절한다. H2 에서는 드러나지 않는다.
     */
    override fun countAllByStratum(
        receivedAfter: Instant,
        receivedAtOrBefore: Instant,
        stratumSize: Long,
    ): Map<Long, Long> {
        val stratum =
            Expressions.numberTemplate(
                Long::class.javaObjectType,
                "({0} / ${stratumSize}L)",
                playerPercentileValueEntity.collectionPlayerId,
            )
        val count = playerPercentileValueEntity.collectionPlayerId.count()
        return queryFactory
            .select(stratum, count)
            .from(playerPercentileValueEntity)
            .where(
                playerPercentileValueEntity.receivedAt.gt(receivedAfter),
                playerPercentileValueEntity.receivedAt.loe(receivedAtOrBefore),
            ).groupBy(stratum)
            .fetch()
            .associate { it.get(stratum)!! to it.get(count)!! }
    }
}
