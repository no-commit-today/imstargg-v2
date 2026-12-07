package com.imstargg.archexample.api.operation.implement

import com.imstargg.archexample.infrastructure.db.core.brawlstars.ExBrawlerEntity
import com.imstargg.archexample.infrastructure.db.core.brawlstars.ExBrawlerJpaRepository
import com.imstargg.archexample.infrastructure.redis.core.brawlstars.ExBrawlerCacheRepository

class ExOperationDataWriter(
    private val repository: ExBrawlerJpaRepository,
    private val cache: ExBrawlerCacheRepository,
) {
    fun write(entity: ExBrawlerEntity) {
        repository.save(entity)
        repository.deleteById(1L)
        cache.evict(1L)
        entity.updateName("a")
        entity.name = "b"
    }
}
