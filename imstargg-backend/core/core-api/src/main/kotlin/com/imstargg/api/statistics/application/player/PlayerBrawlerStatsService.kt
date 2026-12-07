package com.imstargg.api.statistics.application.player

import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.statistics.domain.player.PlayerBrawlerStats
import com.imstargg.api.statistics.implement.player.PlayerBrawlerStatsRepositoryWithCache
import com.imstargg.core.enums.BattleType
import org.springframework.stereotype.Service
import java.time.Instant

@Service
class PlayerBrawlerStatsService(
    private val playerBrawlerStatsRepositoryWithCache: PlayerBrawlerStatsRepositoryWithCache,
) {
    fun get(
        playerTag: BrawlStarsTag,
        battleType: BattleType,
        startAt: Instant,
        endAt: Instant,
    ): PlayerBrawlerStats =
        playerBrawlerStatsRepositoryWithCache.find(
            playerTag = playerTag,
            battleType = battleType,
            startAt = startAt,
            endAt = endAt,
        )
}
