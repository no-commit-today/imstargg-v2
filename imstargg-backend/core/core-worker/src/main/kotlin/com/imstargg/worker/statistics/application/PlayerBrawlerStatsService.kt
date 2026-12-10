package com.imstargg.worker.statistics.application

import com.imstargg.worker.statistics.implement.PlayerBrawlerStatsCache
import org.springframework.stereotype.Service

@Service
class PlayerBrawlerStatsService(
    private val playerBrawlerStatsCache: PlayerBrawlerStatsCache,
) {
    /**
     * 그 플레이어의 브롤러 통계 캐시를 지운다. 새 전적이 커밋된 뒤에 불러야 한다. 커밋 전에 지우면 동시 조회가
     * 새 전적이 빠진 상태로 다시 채울 수 있다.
     */
    fun evict(playerTag: String) {
        playerBrawlerStatsCache.evict(playerTag)
    }
}
