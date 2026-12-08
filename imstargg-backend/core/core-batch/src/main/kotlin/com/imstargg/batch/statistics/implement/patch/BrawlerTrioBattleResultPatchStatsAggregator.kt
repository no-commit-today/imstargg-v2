package com.imstargg.batch.statistics.implement.patch

import com.imstargg.batch.statistics.domain.BrawlerTrioBattleStatsKey
import com.imstargg.batch.statistics.domain.StatsBattleTeamPlayer
import com.imstargg.batch.statistics.domain.StatsBotBattlePolicy
import com.imstargg.batch.statistics.domain.StatsResultBattle
import com.imstargg.batch.statistics.domain.patch.PatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.PatchStatsCount
import com.imstargg.batch.statistics.implement.ResultCountAccumulator
import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.EnumCodeType
import com.imstargg.core.enums.StatsTierRange

/**
 * 같은 팀 브롤러 3인 조합(3v3 한 팀 전체)의 승/패/무 결과 통계를 브롤러(X) 기준으로 집계한다.
 *
 * ## 집계 키
 * 티어 구간 × 브롤러(X) × (짝1 < 짝2). 팀의 플레이어마다 X 로 두고, 나머지 둘을 id 오름차순으로 짝1·짝2 에 넣어 한 줄씩 센다.
 * 그래서 3인 조합 하나는 X 가 다른 세 키로 쌓인다. 이벤트는 키에 없다.
 *
 * ## 팀 인원
 * 팀 인원이 정확히 3명인 팀만 센다. 3명이 아닌 팀은 조용히 건너뛴다.
 *
 * ## 티어 규칙
 * X 본인 trophies 로 [StatsTierRange.resolveAll] 한다. 짝의 trophies 는 보지 않으므로 상위 티어에서는 X 마다 값이 다르다.
 * 예전에는 조합을 정렬한 한 키로 세고 세 멤버 trophies 의 최솟값으로 티어를 정했다. 전체 조합 순위를 없애 조합은 브롤러 상세에서
 * 그 브롤러의 것만 보이므로, 상위 티어를 "X 의 플레이어가 그 티어일 때"로 바꿨다
 * (`docs/superpowers/specs/2026-11-16-patch-statistics-switch-design.md` 결정 4·5·6).
 *
 * ## 줄 수
 * 3대3 한 판은 티어 구간 하나 기준으로 6줄을 만든다(팀마다 X 3명 = 3줄, 두 팀). 예전 규칙에서는 2줄이었다.
 *
 * ## 결과 방향
 * 아군 팀은 전투 결과 그대로, 적 팀은 [BattleResult.opposite] 로 집계한다.
 *
 * ## 봇 전투 제외
 * 봇 전투([StatsBotBattlePolicy])는 전투 단위로 건너뛴다. 티어 구간을 정하기 전이라 어느 티어 줄에도 들지 않는다.
 */
class BrawlerTrioBattleResultPatchStatsAggregator : PatchStatsAggregator<StatsResultBattle> {
    private val resultCounts = ResultCountAccumulator<BrawlerTrioBattleStatsKey>()

    override fun aggregate(battle: StatsResultBattle) {
        if (StatsBotBattlePolicy.isBotBattle(battle)) return
        val battleType = EnumCodeType.findByCode<BattleType>(battle.type) ?: return
        val battleResult = EnumCodeType.findByCode<BattleResult>(battle.result) ?: return

        for (team in battle.playerTeams()) {
            doAggregate(battle.id, team, battleType, battleResult)
        }
        for (team in battle.enemyTeams()) {
            doAggregate(battle.id, team, battleType, battleResult.opposite())
        }
    }

    private fun doAggregate(
        battleId: Long?,
        team: List<StatsBattleTeamPlayer>,
        battleType: BattleType,
        battleResult: BattleResult,
    ) {
        if (team.size != TRIO_TEAM_SIZE) return

        val brawlers = team.map { it.brawler }
        val sortedIds = brawlers.map { it.brawlStarsId }.sorted()
        require(sortedIds.distinct().size == TRIO_TEAM_SIZE) {
            "같은 팀에 중복된 브롤러가 있습니다. battleId=$battleId, brawlStarsIds=$sortedIds"
        }

        for (brawler in brawlers) {
            val pairIds = sortedIds - brawler.brawlStarsId
            val tierRanges = StatsTierRange.resolveAll(battleType, brawler.trophies)
            for (tierRange in tierRanges) {
                val key =
                    BrawlerTrioBattleStatsKey(
                        brawlerBrawlStarsId = brawler.brawlStarsId,
                        pairBrawler1BrawlStarsId = pairIds[0],
                        pairBrawler2BrawlStarsId = pairIds[1],
                        tierRange = tierRange,
                    )
                resultCounts.add(key, battleResult)
            }
        }
    }

    override fun toCounts(): Sequence<PatchStatsCount> =
        resultCounts.map { key, resultCount ->
            PatchStatsCount(
                keys =
                    listOf(
                        key.tierRange.name,
                        key.brawlerBrawlStarsId,
                        key.pairBrawler1BrawlStarsId,
                        key.pairBrawler2BrawlStarsId,
                    ),
                counts = listOf(resultCount.victoryCount, resultCount.defeatCount, resultCount.drawCount, resultCount.totalCount),
            )
        }

    companion object {
        private const val TRIO_TEAM_SIZE = 3
    }
}
