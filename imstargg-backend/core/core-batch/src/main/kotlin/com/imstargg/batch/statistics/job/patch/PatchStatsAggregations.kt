package com.imstargg.batch.statistics.job.patch

import com.imstargg.batch.statistics.domain.StatsBotBattleMonitor
import com.imstargg.batch.statistics.domain.StatsBotLobbyMonitor
import com.imstargg.batch.statistics.domain.StatsRankBattle
import com.imstargg.batch.statistics.domain.StatsResultBattle
import com.imstargg.batch.statistics.domain.patch.BrawlerBattleBanPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.BrawlerBattleRankPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.BrawlerBattleResultPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.BrawlerEnemyBattleResultPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.BrawlerPairBattleResultPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.BrawlerTrioBattleResultPatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.PatchStatsTable
import com.imstargg.batch.statistics.implement.patch.PatchStatsAggregation
import com.imstargg.batch.statistics.implement.patch.StatsBattleReader
import com.imstargg.core.enums.StatsType

/**
 * 여섯 유형의 정의. 테이블 이름과 컬럼 목록은 이름 표 그대로다.
 *
 * 키 컬럼의 순서는 집계기가 내는 keys 의 순서이고 유니크 `uk_{t}__1` 의 순서다(맨 앞의 brawlstars_patch_id 는 빼고 적는다).
 */
class PatchStatsAggregations(
    resultBattleReader: StatsBattleReader<StatsResultBattle>,
    rankBattleReader: StatsBattleReader<StatsRankBattle>,
) {
    val brawlerBattleResult: PatchStatsAggregation<StatsResultBattle> =
        PatchStatsAggregation(
            statsType = StatsType.BRAWLER_BATTLE_RESULT,
            jobName = PatchStatsJobConfig.BRAWLER_BATTLE_RESULT_JOB_NAME,
            table =
                PatchStatsTable(
                    name = "brawler_battle_result_stats",
                    keyColumns = listOf("tier_range", "event_brawlstars_id", "brawler_brawlstars_id"),
                    countColumns = listOf("victory_count", "defeat_count", "draw_count", "total_count", "star_player_count"),
                ),
            reader = resultBattleReader,
            createAggregator = ::BrawlerBattleResultPatchStatsAggregator,
            createBotMonitor = ::StatsBotBattleMonitor,
        )

    val brawlerBattleRank: PatchStatsAggregation<StatsRankBattle> =
        PatchStatsAggregation(
            statsType = StatsType.BRAWLER_BATTLE_RANK,
            jobName = PatchStatsJobConfig.BRAWLER_BATTLE_RANK_JOB_NAME,
            table =
                PatchStatsTable(
                    name = "brawler_battle_rank_stats",
                    keyColumns = listOf("tier_range", "event_brawlstars_id", "brawler_brawlstars_id"),
                    countColumns = (1..10).map { "rank${it}_count" } + "total_count",
                ),
            reader = rankBattleReader,
            createAggregator = ::BrawlerBattleRankPatchStatsAggregator,
            createBotMonitor = ::StatsBotLobbyMonitor,
        )

    val brawlerEnemyBattleResult: PatchStatsAggregation<StatsResultBattle> =
        PatchStatsAggregation(
            statsType = StatsType.BRAWLER_ENEMY_BATTLE_RESULT,
            jobName = PatchStatsJobConfig.BRAWLER_ENEMY_BATTLE_RESULT_JOB_NAME,
            table =
                PatchStatsTable(
                    name = "brawler_enemy_battle_result_stats",
                    keyColumns = listOf("tier_range", "brawler_brawlstars_id", "enemy_brawler_brawlstars_id"),
                    countColumns = RESULT_COUNT_COLUMNS,
                ),
            reader = resultBattleReader,
            createAggregator = ::BrawlerEnemyBattleResultPatchStatsAggregator,
        )

    val brawlerPairBattleResult: PatchStatsAggregation<StatsResultBattle> =
        PatchStatsAggregation(
            statsType = StatsType.BRAWLER_PAIR_BATTLE_RESULT,
            jobName = PatchStatsJobConfig.BRAWLER_PAIR_BATTLE_RESULT_JOB_NAME,
            table =
                PatchStatsTable(
                    name = "brawler_pair_battle_result_stats",
                    keyColumns = listOf("tier_range", "brawler_brawlstars_id", "pair_brawler_brawlstars_id"),
                    countColumns = RESULT_COUNT_COLUMNS,
                ),
            reader = resultBattleReader,
            createAggregator = ::BrawlerPairBattleResultPatchStatsAggregator,
        )

    val brawlerTrioBattleResult: PatchStatsAggregation<StatsResultBattle> =
        PatchStatsAggregation(
            statsType = StatsType.BRAWLER_TRIO_BATTLE_RESULT,
            jobName = PatchStatsJobConfig.BRAWLER_TRIO_BATTLE_RESULT_JOB_NAME,
            table =
                PatchStatsTable(
                    name = "brawler_trio_battle_result_stats",
                    keyColumns =
                        listOf(
                            "tier_range",
                            "brawler_brawlstars_id",
                            "pair_brawler1_brawlstars_id",
                            "pair_brawler2_brawlstars_id",
                        ),
                    countColumns = RESULT_COUNT_COLUMNS,
                ),
            reader = resultBattleReader,
            createAggregator = ::BrawlerTrioBattleResultPatchStatsAggregator,
        )

    val brawlerBattleBan: PatchStatsAggregation<StatsResultBattle> =
        PatchStatsAggregation(
            statsType = StatsType.BRAWLER_BATTLE_BAN,
            jobName = PatchStatsJobConfig.BRAWLER_BATTLE_BAN_JOB_NAME,
            table =
                PatchStatsTable(
                    name = "brawler_battle_ban_stats",
                    keyColumns = listOf("tier_range", "event_brawlstars_id", "brawler_brawlstars_id"),
                    countColumns = listOf("battle_count", "total_count"),
                ),
            reader = resultBattleReader,
            createAggregator = ::BrawlerBattleBanPatchStatsAggregator,
        )

    companion object {
        /** 상대·2인·3인 테이블의 값 컬럼. */
        private val RESULT_COUNT_COLUMNS = listOf("victory_count", "defeat_count", "draw_count", "total_count")
    }
}
