package com.imstargg.batch.statistics.domain.patch

import com.imstargg.batch.statistics.domain.StatsBotBattlePolicy
import com.imstargg.batch.statistics.domain.StatsResultBattle
import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.EnumCodeType
import com.imstargg.core.enums.StatsTierRange

/**
 * 경쟁전에서 밴된 브롤러의 통계를 집계한다.
 *
 * ## 집계 키
 * 티어 구간 × 이벤트 × 밴된 브롤러. 값은 둘이다.
 * - **battleCount**: 그 브롤러가 밴된 전투 수. 한 전투에서 여러 슬롯이 같은 브롤러를 밴해도 1 이다
 * - **totalCount**: 그 브롤러를 밴한 슬롯 수. 한 전투가 한 구간에 더하는 합은 6 이다
 *
 * ## 집계 규칙
 * - **밴 전투**: 경쟁전(`soloRanked`) 2 × 3 전투 중 여섯 슬롯이 모두 찬 전투, 곧 여섯 팀원 모두에게 밴 값이 있는 전투만 센다.
 *   일부만 있으면 전투째로 건너뛴다
 * - **티어 구간**: 로비 최저 랭크(여섯 팀원의 랭크 중 가장 낮은 값)로 정한다. 경쟁전에서는 브롤러의 trophies 가 랭크 값이다
 * - **봇 전투**: 봇 판정([StatsBotBattlePolicy])은 트로피전에만 적용되므로 부르지 않는다
 */
class BrawlerBattleBanPatchStatsAggregator : PatchStatsAggregator<StatsResultBattle> {
    /** 키별 [밴 전투 수, 밴한 슬롯 수]. */
    private val banCounts = mutableMapOf<BrawlerEventBattleStatsKey, LongArray>()

    override fun aggregate(battle: StatsResultBattle) {
        val battleType = EnumCodeType.findByCode<BattleType>(battle.type) ?: return
        // 결과를 알 수 없는 전투는 다른 결과형 집계기처럼 건너뛴다(결과는 밴 집계에 쓰지 않는다)
        EnumCodeType.findByCode<BattleResult>(battle.result) ?: return
        if (battleType != BattleType.SOLO_RANKED) return
        if (battle.teams.size != TEAM_COUNT || battle.teams.any { it.size != TEAM_SIZE }) return

        val players = battle.teams.flatten()
        val bannedBrawlerIds = players.map { it.bannedBrawler?.brawlStarsId ?: return }
        val lobbyMinRank = players.minOf { it.brawler.trophies }

        val slotCountsByBrawler = bannedBrawlerIds.groupingBy { it }.eachCount()
        for (tierRange in StatsTierRange.resolveAll(battleType, lobbyMinRank)) {
            for ((bannedBrawlerId, slotCount) in slotCountsByBrawler) {
                val key =
                    BrawlerEventBattleStatsKey(
                        tierRange = tierRange,
                        eventBrawlStarsId = battle.eventBrawlStarsId,
                        brawlerBrawlStarsId = bannedBrawlerId,
                    )
                val counts = banCounts.getOrPut(key) { LongArray(2) }
                counts[BATTLE_COUNT_INDEX]++
                counts[TOTAL_COUNT_INDEX] += slotCount.toLong()
            }
        }
    }

    override fun toCounts(): Sequence<PatchStatsCount> =
        banCounts.asSequence().map { (key, counts) ->
            PatchStatsCount(
                keys = listOf(key.tierRange.name, key.eventBrawlStarsId, key.brawlerBrawlStarsId),
                counts = listOf(counts[BATTLE_COUNT_INDEX], counts[TOTAL_COUNT_INDEX]),
            )
        }

    companion object {
        private const val TEAM_COUNT = 2
        private const val TEAM_SIZE = 3
        private const val BATTLE_COUNT_INDEX = 0
        private const val TOTAL_COUNT_INDEX = 1
    }
}
