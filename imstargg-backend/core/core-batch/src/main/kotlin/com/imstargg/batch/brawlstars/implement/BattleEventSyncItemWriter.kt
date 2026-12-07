package com.imstargg.batch.brawlstars.implement

import com.imstargg.batch.brawlstars.domain.battle.RankedSeasonCache
import com.imstargg.core.enums.BattleType
import com.imstargg.infrastructure.db.core.brawlstars.collection.BaseCollectionBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventRankedEventEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRankedEventJpaRepository
import org.springframework.batch.infrastructure.item.Chunk
import org.springframework.batch.infrastructure.item.ItemWriter

/** 통계 전투의 경쟁전 전투에서 시즌별 경쟁전 맵 목록을 만든다. 등록 상태 알림은 `battleEventRegistrationAlertJob` 이 맡는다. */
open class BattleEventSyncItemWriter<T : BaseCollectionBattleEntity>(
    private val battleEventRankedEventJpaRepository: BattleEventRankedEventJpaRepository,
) : ItemWriter<T> {
    private val rankedSeasonCache = RankedSeasonCache()
    private val existingRankedEventIds: MutableMap<Int, MutableSet<Long>> = mutableMapOf()

    override fun write(chunk: Chunk<out T>) {
        createRankedEvents(chunk)
    }

    /**
     * 경쟁전 맵 목록은 통계 전투에서만 만든다. 경쟁전에 허용 목록 밖 모드가 들어오면 그 모드의 전투는
     * 통계 전투에 없으므로 그 맵이 목록에서 빠진다.
     */
    private fun createRankedEvents(chunk: Chunk<out BaseCollectionBattleEntity>) {
        val soloRankedBattles = chunk.items.filter { it.type == BattleType.SOLO_RANKED.code }

        for ((seasonId, battles) in soloRankedBattles.groupBy { rankedSeasonCache.get(it.battleAt).id }) {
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
