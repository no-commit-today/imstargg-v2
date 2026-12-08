package com.imstargg.api.statistics.implement

import com.imstargg.api.statistics.domain.StatisticsPatches
import com.imstargg.api.support.CacheNames
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository

@Repository
class StatisticsPatchRepositoryWithCache(
    private val statisticsPatchRepository: StatisticsPatchRepository,
) {
    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v2:statisticsPatches'",
        sync = true,
    )
    fun findStatisticsPatches(): StatisticsPatches = statisticsPatchRepository.findStatisticsPatches()
}
