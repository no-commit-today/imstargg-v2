package com.imstargg.archexample.api.operation.implement

import com.imstargg.archexample.infrastructure.db.core.brawlstars.ExBrawlerEntity
import com.imstargg.archexample.infrastructure.db.core.brawlstars.ExBrawlerJpaRepository
import com.imstargg.archexample.infrastructure.redis.core.brawlstars.ExBrawlerCacheRepository
import com.imstargg.archexample.infrastructure.redis.core.brawlstars.ExBrawlerCacheStore

class ExOperationDataWriter(
    private val repository: ExBrawlerJpaRepository,
    private val cache: ExBrawlerCacheRepository,
    private val cacheStore: ExBrawlerCacheStore,
) {
    fun write(entity: ExBrawlerEntity) {
        repository.save(entity)
        repository.deleteById(1L)
        cache.evict(1L)
        cacheStore.evict(1L)
        entity.updateName("a")
        entity.toRetired()
        entity.name = "b"
    }
}
