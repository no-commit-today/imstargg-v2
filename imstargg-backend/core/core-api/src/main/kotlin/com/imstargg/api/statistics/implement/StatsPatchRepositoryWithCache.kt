package com.imstargg.api.statistics.implement

import com.imstargg.api.statistics.domain.StatsPatches
import com.imstargg.api.support.CacheNames
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository

@Repository
class StatsPatchRepositoryWithCache(
    private val statsPatchRepository: StatsPatchRepository,
) {
    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v3:statsPatches'",
        sync = true,
    )
    fun findStatsPatches(): StatsPatches = statsPatchRepository.findStatsPatches()
}
