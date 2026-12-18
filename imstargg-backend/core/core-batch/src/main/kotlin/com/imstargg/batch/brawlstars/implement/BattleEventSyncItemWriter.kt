package com.imstargg.batch.brawlstars.implement

import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.RankedSeason
import com.imstargg.infrastructure.db.core.brawlstars.collection.BaseCollectionBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventRankedEventEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRankedEventJpaRepository
import com.imstargg.support.datetime.KOREA_ZONE
import org.springframework.batch.infrastructure.item.Chunk
import org.springframework.batch.infrastructure.item.ItemWriter
import java.time.OffsetDateTime

open class BattleEventSyncItemWriter<T : BaseCollectionBattleEntity>(
    private val battleEventRankedEventJpaRepository: BattleEventRankedEventJpaRepository,
) : ItemWriter<T> {
    private val existingRankedEventIds: MutableMap<Int, MutableSet<Long>> = mutableMapOf()

    override fun write(chunk: Chunk<out T>) {
        createRankedEvents(chunk)
    }

    private fun createRankedEvents(chunk: Chunk<out BaseCollectionBattleEntity>) {
        val soloRankedBattlesBySeasonId =
            chunk.items
                .filter { it.type == BattleType.SOLO_RANKED.code }
                .groupBy { RankedSeason.of(OffsetDateTime.ofInstant(it.battleAt, KOREA_ZONE)).id }

        for ((seasonId, battles) in soloRankedBattlesBySeasonId) {
            val existingIds =
                existingRankedEventIds.getOrPut(seasonId) {
                    battleEventRankedEventJpaRepository
                        .findAllByRankedSeasonId(seasonId)
                        .map { it.eventBrawlStarsId }
                        .toMutableSet()
                }

            val newEventIds =
                battles
                    .map { it.eventBrawlStarsId }
                    .distinct()
                    .filter { it !in existingIds }

            if (newEventIds.isEmpty()) continue

            val entities =
                newEventIds.map { eventBrawlStarsId ->
                    BattleEventRankedEventEntity(
                        rankedSeasonId = seasonId,
                        eventBrawlStarsId = eventBrawlStarsId,
                    )
                }

            battleEventRankedEventJpaRepository.saveAll(entities)
            existingIds.addAll(newEventIds)
        }
    }
}
