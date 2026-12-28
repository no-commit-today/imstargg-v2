package com.imstargg.archexample.worker.brawlstars.application

import com.imstargg.archexample.infrastructure.redis.core.brawlstars.ExBrawlerCacheRepository

class ExWorkerCacheService(
    private val cache: ExBrawlerCacheRepository,
)
