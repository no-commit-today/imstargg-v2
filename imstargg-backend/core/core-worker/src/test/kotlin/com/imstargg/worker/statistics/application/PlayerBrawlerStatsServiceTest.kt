package com.imstargg.worker.statistics.application

import com.imstargg.infrastructure.redis.core.statistics.player.PlayerBrawlerStatsCacheStore
import com.imstargg.worker.statistics.implement.PlayerBrawlerStatsCache
import io.mockk.justRun
import io.mockk.mockk
import io.mockk.verify
import org.junit.jupiter.api.Test

class PlayerBrawlerStatsServiceTest {
    private val playerBrawlerStatsCacheStore = mockk<PlayerBrawlerStatsCacheStore>()
    private val sut = PlayerBrawlerStatsService(PlayerBrawlerStatsCache(playerBrawlerStatsCacheStore))

    @Test
    fun `그 플레이어의 브롤러 통계 캐시를 지운다`() {
        // given
        justRun { playerBrawlerStatsCacheStore.evict("#STATS1") }

        // when
        sut.evict("#STATS1")

        // then
        verify(exactly = 1) { playerBrawlerStatsCacheStore.evict("#STATS1") }
    }
}
