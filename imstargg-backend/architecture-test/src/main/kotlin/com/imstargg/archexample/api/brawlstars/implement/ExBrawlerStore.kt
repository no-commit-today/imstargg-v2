package com.imstargg.archexample.api.brawlstars.implement

import com.imstargg.archexample.infrastructure.db.core.brawlstars.ExBrawlerEntity
import com.imstargg.archexample.infrastructure.db.core.brawlstars.ExBrawlerJpaRepository
import com.imstargg.archexample.infrastructure.redis.core.brawlstars.ExBrawlerCacheRepository

class ExBrawlerStore(
    private val repository: ExBrawlerJpaRepository,
    private val cache: ExBrawlerCacheRepository,
) {
    fun store(entity: ExBrawlerEntity) {
        repository.save(entity)
        cache.evict(entity.id)
    }
}
