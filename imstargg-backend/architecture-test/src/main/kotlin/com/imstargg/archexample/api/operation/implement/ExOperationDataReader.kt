package com.imstargg.archexample.api.operation.implement

import com.imstargg.archexample.infrastructure.db.core.brawlstars.ExBrawlerEntity
import com.imstargg.archexample.infrastructure.db.core.brawlstars.ExBrawlerJpaRepository
import com.imstargg.archexample.infrastructure.redis.core.brawlstars.ExBrawlerCacheRepository
import com.imstargg.archexample.infrastructure.redis.core.brawlstars.ExBrawlerCacheStore

class ExOperationDataReader(
    private val repository: ExBrawlerJpaRepository,
    private val cache: ExBrawlerCacheRepository,
    private val cacheStore: ExBrawlerCacheStore,
) {
    fun read(entity: ExBrawlerEntity): String {
        repository.findAllByName("a")
        repository.existsById(1L)
        repository.aggregateByName("a")
        cache.find(1L)
        cacheStore.find(1L)
        return entity.name + entity.toLabel()
    }
}
