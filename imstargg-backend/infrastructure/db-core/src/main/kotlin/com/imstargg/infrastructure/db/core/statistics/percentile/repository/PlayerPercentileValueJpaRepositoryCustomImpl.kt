package com.imstargg.infrastructure.db.core.statistics.percentile.repository

import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow
import com.imstargg.infrastructure.db.core.statistics.percentile.QPlayerPercentileValueEntity.Companion.playerPercentileValueEntity
import com.querydsl.core.types.Projections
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
}
