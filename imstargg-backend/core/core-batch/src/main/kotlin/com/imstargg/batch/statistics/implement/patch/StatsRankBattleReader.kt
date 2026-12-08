package com.imstargg.batch.statistics.implement.patch

import com.imstargg.batch.statistics.domain.StatsRankBattle
import com.imstargg.batch.statistics.domain.patch.PatchDateRange
import com.imstargg.batch.statistics.implement.StatsBattleAssembler
import com.imstargg.batch.support.querydsl.forEachKeysetPage
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionRankBattleEntity.Companion.collectionRankBattleEntity
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManagerFactory
import java.time.Instant
import java.time.LocalDate

class StatsRankBattleReader(
    private val entityManagerFactory: EntityManagerFactory,
    private val pageSize: Long,
    private val assembler: StatsBattleAssembler,
) : StatsBattleReader<StatsRankBattle> {
    override fun findBattleIdCap(
        createdAtCap: Instant,
        startBattleDate: LocalDate,
    ): Long? =
        entityManagerFactory.createEntityManager().use { em ->
            JPAQueryFactory(em)
                .select(collectionRankBattleEntity.id.max())
                .from(collectionRankBattleEntity)
                .where(
                    collectionRankBattleEntity.battleDate.goe(startBattleDate),
                    collectionRankBattleEntity.createdAt.loe(createdAtCap),
                ).fetchOne()
        }

    override fun findEarliestBattleDate(): LocalDate? =
        entityManagerFactory.createEntityManager().use { em ->
            JPAQueryFactory(em)
                .select(collectionRankBattleEntity.battleDate.min())
                .from(collectionRankBattleEntity)
                .fetchOne()
        }

    override fun read(
        dateRange: PatchDateRange,
        afterBattleId: Long,
        battleIdCap: Long,
        consume: (List<StatsRankBattle>) -> Unit,
    ) {
        entityManagerFactory.createEntityManager().use { em ->
            forEachKeysetPage(
                entityManager = em,
                pageSize = pageSize,
                idPath = collectionRankBattleEntity.id,
                idOf = { it.id!! },
                afterId = afterBattleId,
                idCap = battleIdCap,
                baseQuery = { queryFactory ->
                    queryFactory
                        .selectFrom(collectionRankBattleEntity)
                        .where(
                            collectionRankBattleEntity.battleDate.goe(dateRange.startDate),
                            dateRange.endDate?.let { collectionRankBattleEntity.battleDate.loe(it) },
                        )
                },
            ) { battles -> consume(assembler.assembleRank(battles)) }
        }
    }
}
