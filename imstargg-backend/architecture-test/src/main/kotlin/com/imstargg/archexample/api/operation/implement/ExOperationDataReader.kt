package com.imstargg.archexample.api.operation.implement

import com.imstargg.archexample.infrastructure.db.core.brawlstars.ExBrawlerEntity
import com.imstargg.archexample.infrastructure.db.core.brawlstars.ExBrawlerJpaRepository
import com.imstargg.archexample.infrastructure.redis.core.brawlstars.ExBrawlerCacheRepository

class ExOperationDataReader(
    private val repository: ExBrawlerJpaRepository,
    private val cache: ExBrawlerCacheRepository,
) {
    fun read(entity: ExBrawlerEntity): String {
        repository.findAllByName("a")
        repository.existsById(1L)
        cache.find(1L)
        return entity.name + entity.toLabel()
    }
}
