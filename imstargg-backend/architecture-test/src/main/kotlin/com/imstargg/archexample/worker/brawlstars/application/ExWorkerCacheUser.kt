package com.imstargg.archexample.worker.brawlstars.application

import com.imstargg.archexample.infrastructure.redis.core.brawlstars.ExBrawlerCacheRepository

class ExWorkerCacheUser(
    private val cache: ExBrawlerCacheRepository,
)
