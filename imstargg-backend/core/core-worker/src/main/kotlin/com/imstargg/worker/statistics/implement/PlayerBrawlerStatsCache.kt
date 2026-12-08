package com.imstargg.worker.statistics.implement

import com.imstargg.infrastructure.redis.core.statistics.player.PlayerBrawlerStatsCacheStore
import org.springframework.stereotype.Component

/**
 * 플레이어 브롤러 통계 캐시(core-api 가 채운다). 워커는 지우기만 한다.
 */
@Component
class PlayerBrawlerStatsCache(
    private val playerBrawlerStatsCacheStore: PlayerBrawlerStatsCacheStore,
) {
    fun evict(playerTag: String) {
        playerBrawlerStatsCacheStore.evict(playerTag)
    }
}
