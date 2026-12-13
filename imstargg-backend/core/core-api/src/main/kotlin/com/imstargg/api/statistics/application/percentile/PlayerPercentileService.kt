package com.imstargg.api.statistics.application.percentile

import com.imstargg.api.statistics.domain.percentile.PlayerPercentileAccount
import com.imstargg.api.statistics.domain.percentile.PlayerPercentiles
import com.imstargg.api.statistics.implement.percentile.PlayerPercentileGenerationRepositoryWithCache
import org.springframework.stereotype.Service

@Service
class PlayerPercentileService(
    private val playerPercentileGenerationRepositoryWithCache: PlayerPercentileGenerationRepositoryWithCache,
) {
    /** 세대가 없으면 PlayerPercentiles.EMPTY. */
    fun get(account: PlayerPercentileAccount): PlayerPercentiles =
        playerPercentileGenerationRepositoryWithCache.findLatest()?.percentilesOf(account)
            ?: PlayerPercentiles.EMPTY
}
