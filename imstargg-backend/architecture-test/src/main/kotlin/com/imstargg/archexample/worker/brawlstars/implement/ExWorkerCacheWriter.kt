package com.imstargg.archexample.worker.brawlstars.implement

import com.imstargg.archexample.infrastructure.redis.core.brawlstars.ExBrawlerCacheRepository

class ExWorkerCacheWriter(
    private val cache: ExBrawlerCacheRepository,
)
