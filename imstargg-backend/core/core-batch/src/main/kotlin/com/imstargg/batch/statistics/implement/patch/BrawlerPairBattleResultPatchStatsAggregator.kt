package com.imstargg.batch.statistics.implement.patch

import com.imstargg.batch.statistics.domain.BrawlerPairBattleStatsKey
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
 * 같은 팀 브롤러 2인 조합의 승/패/무 결과 통계를 브롤러(X) 기준으로 집계한다.
 *
 * ## 집계 키
 * 티어 구간 × 브롤러(X) × 짝. 팀의 플레이어마다 X 로 두고, 같은 팀의 다른 플레이어마다 짝으로 한 줄씩 센다.
 * 그래서 2인 조합 하나는 방향이 다른 두 키(`(X, 짝)`, `(짝, X)`)로 쌓인다. 이벤트는 키에 없다.
 *
 * ## 티어 규칙
 * X 본인 trophies 로 [StatsTierRange.resolveAll] 한다. 짝의 trophies 는 보지 않으므로 상위 티어에서는 방향마다 값이 다르다.
 * 예전에는 조합을 정렬한 한 키로 세고 두 멤버 trophies 의 최솟값으로 티어를 정했다. 전체 조합 순위를 없애 조합은 브롤러 상세에서
 * 그 브롤러의 것만 보이므로, 상위 티어를 "X 의 플레이어가 그 티어일 때"로 바꿨다
 * (`docs/superpowers/specs/2026-11-16-patch-statistics-switch-design.md` 결정 4·5·6).
 *
 * ## 줄 수
 * 3대3 한 판은 티어 구간 하나 기준으로 12줄을 만든다(팀마다 X 3명 × 짝 2명 = 6줄, 두 팀). 예전 규칙에서는 6줄이었다.
 *
 * ## 결과 방향
 * 아군 팀은 전투 결과 그대로, 적 팀은 [BattleResult.opposite] 로 집계한다.
 *
 * ## 봇 전투 제외
 * 봇 전투([StatsBotBattlePolicy])는 전투 단위로 건너뛴다. 티어 구간을 정하기 전이라 어느 티어 줄에도 들지 않는다.
 */
class BrawlerPairBattleResultPatchStatsAggregator : PatchStatsAggregator<StatsResultBattle> {
    private val resultCounts = ResultCountAccumulator<BrawlerPairBattleStatsKey>()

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
        if (team.size < MIN_PAIR_TEAM_SIZE) return

        for (i in team.indices) {
            val brawler = team[i].brawler
            val tierRanges = StatsTierRange.resolveAll(battleType, brawler.trophies)
            for (j in team.indices) {
                if (i == j) continue
                val pairBrawler = team[j].brawler
                require(brawler.brawlStarsId != pairBrawler.brawlStarsId) {
                    "같은 팀에 중복된 브롤러가 있습니다. battleId=$battleId, brawlStarsId=${brawler.brawlStarsId}"
                }

                for (tierRange in tierRanges) {
                    val key =
                        BrawlerPairBattleStatsKey(
                            brawlerBrawlStarsId = brawler.brawlStarsId,
                            pairBrawlerBrawlStarsId = pairBrawler.brawlStarsId,
                            tierRange = tierRange,
                        )
                    resultCounts.add(key, battleResult)
                }
            }
        }
    }

    override fun toCounts(): Sequence<PatchStatsCount> =
        resultCounts.map { key, resultCount ->
            PatchStatsCount(
                keys = listOf(key.tierRange.name, key.brawlerBrawlStarsId, key.pairBrawlerBrawlStarsId),
                counts = listOf(resultCount.victoryCount, resultCount.defeatCount, resultCount.drawCount, resultCount.totalCount),
            )
        }

    companion object {
        private const val MIN_PAIR_TEAM_SIZE = 2
    }
}
