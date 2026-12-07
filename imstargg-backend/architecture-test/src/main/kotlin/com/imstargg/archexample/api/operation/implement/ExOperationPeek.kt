package com.imstargg.archexample.api.operation.implement

import com.imstargg.archexample.api.brawlstars.implement.ExBrawlerCache
import com.imstargg.archexample.api.brawlstars.implement.ExBrawlerRepository

class ExOperationPeek(
    private val repository: ExBrawlerRepository,
    private val cache: ExBrawlerCache,
)
