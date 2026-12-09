package com.imstargg.api.brawlstars.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.event.BattleEvent
import com.imstargg.api.brawlstars.domain.event.RotationBattleEvent
import com.imstargg.api.support.CacheNames
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRankedEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationJpaRepository
import org.springframework.cache.CacheManager
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
class BattleEventRepositoryWithCache(
    private val battleEventRepository: BattleEventRepository,
    private val battleEventRotationJpaRepository: BattleEventRotationJpaRepository,
    private val battleEventRotationItemJpaRepository: BattleEventRotationItemJpaRepository,
    private val battleEventRankedEventJpaRepository: BattleEventRankedEventJpaRepository,
    cacheManager: CacheManager,
) {
    private val eventCache = requireNotNull(cacheManager.getCache(CacheNames.BATTLE_EVENT))

    @Cacheable(cacheNames = [CacheNames.BATTLE_EVENT], key = "#id")
    fun find(id: BrawlStarsId): BattleEvent? = battleEventRepository.find(id)

    @Cacheable(cacheNames = [CacheNames.BATTLE_EVENT], key = "'all'")
    fun findAll(): List<BattleEvent> = battleEventRepository.findAll()

    fun findAllByIds(ids: Collection<BrawlStarsId>): Map<BrawlStarsId, BattleEvent> {
        val eventsById = mutableMapOf<BrawlStarsId, BattleEvent>()
        val missingIds = mutableSetOf<Long>()
        for (id in ids.distinct()) {
            val event = eventCache.get(id.value, BattleEvent::class.java)
            if (event == null) {
                missingIds.add(id.value)
            } else {
                eventsById[id] = event
            }
        }
        if (missingIds.isNotEmpty()) {
            for (event in battleEventRepository.findAll(missingIds)) {
                eventCache.put(event.id.value, event)
                eventsById[event.id] = event
            }
        }
        return eventsById
    }

    @Transactional(readOnly = true)
    fun findAllCurrentRotationEvents(): List<RotationBattleEvent> {
        val latestRotation =
            battleEventRotationJpaRepository.findTopByOrderByCollectedAtDesc()
                ?: return emptyList()
        val items = battleEventRotationItemJpaRepository.findAllByBattleEventRotation(latestRotation).distinctBy { it.eventBrawlStarsId }
        if (items.isEmpty()) return emptyList()
        val eventsById = battleEventRepository.findAll(items.map { it.eventBrawlStarsId }).associateBy { it.id }
        return items.mapNotNull { item ->
            eventsById[BrawlStarsId(item.eventBrawlStarsId)]?.let { event ->
                RotationBattleEvent(
                    event = event,
                    startTime = item.startTime,
                    endTime = item.endTime,
                )
            }
        }
    }

    fun findAllRankedEventBrawlStarsIds(rankedSeasonId: Int): List<BrawlStarsId> =
        battleEventRankedEventJpaRepository
            .findAllByRankedSeasonId(rankedSeasonId)
            .map { BrawlStarsId(it.eventBrawlStarsId) }
}
