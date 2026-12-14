package com.imstargg.batch.statistics.job.patch

import com.imstargg.batch.statistics.domain.StatsBotBattleMonitor
import com.imstargg.batch.statistics.domain.StatsBotLobbyMonitor
import com.imstargg.batch.statistics.domain.StatsRankBattle
import com.imstargg.batch.statistics.domain.StatsResultBattle
import com.imstargg.batch.statistics.domain.patch.BrawlerBattleBanPatchStatsAggregator
import com.imstargg.batch.statistics.implement.patch.StatsBattleReader
import com.imstargg.core.enums.StatsType
import io.mockk.mockk
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class PatchStatsAggregationsTest {
    private val sut =
        PatchStatsAggregations(
            mockk<StatsBattleReader<StatsResultBattle>>(),
            mockk<StatsBattleReader<StatsRankBattle>>(),
        )

    @Test
    fun `1인 승률은 전투 봇 감시를 단다`() {
        assertThat(sut.brawlerBattleResult.createBotMonitor?.invoke()).isInstanceOf(StatsBotBattleMonitor::class.java)
    }

    @Test
    fun `1인 순위는 로비 봇 감시를 단다`() {
        assertThat(sut.brawlerBattleRank.createBotMonitor?.invoke()).isInstanceOf(StatsBotLobbyMonitor::class.java)
    }

    @Test
    fun `상대, 2인, 3인, 밴은 봇 감시를 달지 않는다`() {
        val monitors =
            listOf(
                sut.brawlerEnemyBattleResult.createBotMonitor,
                sut.brawlerPairBattleResult.createBotMonitor,
                sut.brawlerTrioBattleResult.createBotMonitor,
                sut.brawlerBattleBan.createBotMonitor,
            )
        assertThat(monitors).hasSize(4).containsOnlyNulls()
    }

    @Test
    fun `밴 유형은 결과형 리더로 밴 통계 테이블에 쓴다`() {
        assertThat(sut.brawlerBattleBan.statsType).isEqualTo(StatsType.BRAWLER_BATTLE_BAN)
        assertThat(sut.brawlerBattleBan.jobName).isEqualTo("brawlerBattleBanPatchStatsJob")
        assertThat(sut.brawlerBattleBan.table.name).isEqualTo("brawler_battle_ban_stats")
        assertThat(sut.brawlerBattleBan.table.keyColumns).containsExactly("tier_range", "event_brawlstars_id", "brawler_brawlstars_id")
        assertThat(sut.brawlerBattleBan.table.countColumns).containsExactly("battle_count", "total_count")
        assertThat(sut.brawlerBattleBan.createAggregator()).isInstanceOf(BrawlerBattleBanPatchStatsAggregator::class.java)
    }
}
