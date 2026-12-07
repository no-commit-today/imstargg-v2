package com.imstargg.core.batch.job.statistics.patch

import com.imstargg.core.batch.domain.statistics.StatsResultBattle
import com.imstargg.core.batch.domain.statistics.patch.PatchDateRange
import com.imstargg.core.batch.job.statistics.StatsBattleAssembler
import com.imstargg.infrastructure.db.core.brawlstars.collection.QCollectionResultBattleEntity.Companion.collectionResultBattleEntity
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManagerFactory
import java.time.Instant
import java.time.LocalDate

class StatsResultBattleReader(
    private val entityManagerFactory: EntityManagerFactory,
    private val pageSize: Long,
    private val assembler: StatsBattleAssembler,
) : StatsBattleReader<StatsResultBattle> {
    override fun findBattleIdCap(
        createdAtCap: Instant,
        startBattleDate: LocalDate,
    ): Long? =
        entityManagerFactory.createEntityManager().use { em ->
            JPAQueryFactory(em)
                .select(collectionResultBattleEntity.id.max())
                .from(collectionResultBattleEntity)
                .where(
                    collectionResultBattleEntity.battleDate.goe(startBattleDate),
                    collectionResultBattleEntity.createdAt.loe(createdAtCap),
                ).fetchOne()
        }

    override fun findEarliestBattleDate(): LocalDate? =
        entityManagerFactory.createEntityManager().use { em ->
            JPAQueryFactory(em)
                .select(collectionResultBattleEntity.battleDate.min())
                .from(collectionResultBattleEntity)
                .fetchOne()
        }

    override fun read(
        dateRange: PatchDateRange,
        afterBattleId: Long,
        battleIdCap: Long,
        consume: (List<StatsResultBattle>) -> Unit,
    ) {
        entityManagerFactory.createEntityManager().use { em ->
            val queryFactory = JPAQueryFactory(em)
            var lastId = afterBattleId

            while (true) {
                em.clear()

                val battles =
                    queryFactory
                        .selectFrom(collectionResultBattleEntity)
                        .where(
                            collectionResultBattleEntity.battleDate.goe(dateRange.startDate),
                            dateRange.endDate?.let { collectionResultBattleEntity.battleDate.loe(it) },
                            collectionResultBattleEntity.id.gt(lastId),
                            collectionResultBattleEntity.id.loe(battleIdCap),
                        ).orderBy(collectionResultBattleEntity.id.asc())
                        .limit(pageSize)
                        .fetch()

                if (battles.isEmpty()) break
                lastId = battles.last().id!!
                consume(assembler.assembleResult(battles))
            }
        }
    }
}
