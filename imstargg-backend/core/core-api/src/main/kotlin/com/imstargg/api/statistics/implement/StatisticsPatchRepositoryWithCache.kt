package com.imstargg.api.statistics.implement

import com.imstargg.api.statistics.domain.StatisticsPatches
import com.imstargg.api.support.CacheNames
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository

/**
 * 주의: 키 형식을 바꾸면 `v{N}:` prefix 를 범프한다 — `StatisticsCacheKeyTest` 가 스냅샷으로 잡는다.
 */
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
