package com.imstargg.core.batch.job.statistics.patch

import com.imstargg.core.batch.domain.statistics.StatsRankBattle
import com.imstargg.core.batch.domain.statistics.patch.PatchDateRange
import com.imstargg.core.batch.job.statistics.StatsBattleAssembler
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
            val queryFactory = JPAQueryFactory(em)
            var lastId = afterBattleId

            while (true) {
                em.clear()

                val battles =
                    queryFactory
                        .selectFrom(collectionRankBattleEntity)
                        .where(
                            collectionRankBattleEntity.battleDate.goe(dateRange.startDate),
                            dateRange.endDate?.let { collectionRankBattleEntity.battleDate.loe(it) },
                            collectionRankBattleEntity.id.gt(lastId),
                            collectionRankBattleEntity.id.loe(battleIdCap),
                        ).orderBy(collectionRankBattleEntity.id.asc())
                        .limit(pageSize)
                        .fetch()

                if (battles.isEmpty()) break
                lastId = battles.last().id!!
                consume(assembler.assembleRank(battles))
            }
        }
    }
}
