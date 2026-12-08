package com.imstargg.worker.renewal.implement

import com.imstargg.worker.statistics.application.PlayerBrawlerStatsService
import org.springframework.stereotype.Component

/**
 * 갱신 실행이 statistics 에 맡기는 창구. 새 전적이 반영된 플레이어의 브롤러 통계 캐시 삭제를 맡긴다.
 */
@Component
class StatisticsRequester(
    private val playerBrawlerStatsService: PlayerBrawlerStatsService,
) {
    fun evictPlayerBrawlerStats(playerTag: String) {
        playerBrawlerStatsService.evict(playerTag)
    }
}
