package com.imstargg.batch.statistics.domain.patch

import com.imstargg.batch.statistics.domain.StatsBattleTeamPlayer
import com.imstargg.batch.statistics.domain.StatsBotBattlePolicy
import com.imstargg.batch.statistics.domain.StatsRankBattle
import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.core.enums.EnumCodeType
import com.imstargg.core.enums.StatsTierRange

/**
 * 개별 브롤러의 순위(rank) 분포 통계를 집계한다.
 *
 * ## 집계 키
 * 티어 구간 × 이벤트 × 브롤러. 값은 1위부터 10위까지의 횟수와 합계다.
 *
 * ## 집계 규칙
 * 전투 날짜([StatsRankBattle.battleDate])가 [CollectionEventModeType.RANK_LOBBY_START_DATE] 앞인지 이상인지로 갈라 센다.
 * 같은 원본 줄은 평소 읽기·범위 맞추기·재집계 어디서 읽어도 같은 값을 낸다.
 *
 * ### 시작일 앞
 * - **아군 팀(playerTeam)만** 집계하고 순위는 전투의 순위(`battleRank`)다 (순위형 배틀에는 적군 개념이 없음)
 * - **봇 로비**: 봇 로비 판정에 걸린 전투([StatsBotBattlePolicy.RankLobby.isBotLobby])는 전투 단위로 건너뛴다.
 *   티어 구간을 정하기 전이라 어느 티어 줄에도 들지 않는다
 *
 * ### 시작일 이상
 * 아래 중 하나라도 걸리면 그 로비는 세지 않는다.
 * - 팀 구성이 순위형 수집 유형(아래 **모드**)과 맞지 않는다
 * - 쇼다운 판정의 적용 범위 밖이다([StatsBotBattlePolicy.rankLobby] 가 `null`)
 * - 봇 로비이거나([StatsBotBattlePolicy.RankLobby.isBotLobby]) 기본 이름 슬롯이 있다([StatsBotBattlePolicy.RankLobby.hasDefaultNamePlayer])
 * - 수집자 팀의 순번 + 1 이 전투의 순위와 다르다([StatsRankBattle.rankMatchesTeamIndex])
 *
 * 통과하면 **모든 팀의 모든 슬롯**을 그 팀의 순번 + 1 위로 센다. 같은 팀의 슬롯은 같은 순위다.
 * 티어 구간은 슬롯마다 그 슬롯 본인의 트로피로 정하므로 한 로비의 슬롯들이 서로 다른 구간에 들 수 있다.
 * 설계: docs/superpowers/specs/2026-11-29-showdown-all-slot-stats-design.md 3.4
 *
 * ### 공통
 * - 순위(1위~N위)를 분포로 누적한다 (예: 1위 5회, 2위 3회, ...). 순위가 10 을 넘으면 실패하고,
 *   1 미만이면 세지 않는다. 패치 통계 테이블에는 합이 0 인 줄을 두지 않으므로,
 *   순위가 1 미만인 전투만 있는 키는 값이 모두 0 인 줄을 내지 않는다
 * - **티어 구간**: 각 플레이어 본인의 트로피 기준으로 결정
 * - **모드**: 솔로·듀오·트리오 쇼다운 유형의 팀 구성인 전투만 집계한다. 모드를 거르지 않던 이전 수집기가 쓴 원본에는
 *   20인 솔로 쇼다운(75)·10팀 듀오 쇼다운(86)이 섞여 있다. 모드 75 는 순위가 1~20 이라 순위 분포(최대 10위)에 담을 수 없고,
 *   순위 10 을 넘는 전투만 빼면 상위 10등만 남아 그 이벤트의 순위 분포가 틀린 값이 되므로 모드 단위로 건너뛴다.
 */
class BrawlerBattleRankPatchStatsAggregator : PatchStatsAggregator<StatsRankBattle> {
    private val rankCounts = mutableMapOf<BrawlerEventBattleStatsKey, LongArray>()

    override fun aggregate(battle: StatsRankBattle) {
        if (CollectionEventModeType.find(BattleEventModeResultType.RANK, battle.teams.map { it.size }) == null) return
        val battleType = EnumCodeType.findByCode<BattleType>(battle.type) ?: return

        if (battle.battleDate < CollectionEventModeType.RANK_LOBBY_START_DATE) {
            if (StatsBotBattlePolicy.rankLobby(battle)?.isBotLobby() == true) return
            for (team in battle.playerTeams()) {
                countTeam(battle = battle, battleType = battleType, team = team, rank = battle.battleRank)
            }
        } else {
            val lobby = StatsBotBattlePolicy.rankLobby(battle) ?: return
            if (lobby.isBotLobby() || lobby.hasDefaultNamePlayer()) return
            if (!battle.rankMatchesTeamIndex()) return
            battle.teams.forEachIndexed { teamIdx, team ->
                countTeam(battle = battle, battleType = battleType, team = team, rank = teamIdx + 1)
            }
        }
    }

    /** [team] 의 모든 슬롯을 [rank] 위로, 슬롯 본인의 트로피가 드는 티어 구간마다 센다. */
    private fun countTeam(
        battle: StatsRankBattle,
        battleType: BattleType,
        team: List<StatsBattleTeamPlayer>,
        rank: Int,
    ) {
        for (player in team) {
            for (tierRange in StatsTierRange.resolveAll(battleType, player.brawler.trophies)) {
                val key =
                    BrawlerEventBattleStatsKey(
                        tierRange = tierRange,
                        eventBrawlStarsId = battle.eventBrawlStarsId,
                        brawlerBrawlStarsId = player.brawler.brawlStarsId,
                    )
                require(rank <= MAX_RANK) { "rank($rank)는 최대 $MAX_RANK 이어야 합니다." }
                if (rank < 1) continue
                rankCounts.getOrPut(key) { LongArray(MAX_RANK) }[rank - 1]++
            }
        }
    }

    override fun toCounts(): Sequence<PatchStatsCount> =
        rankCounts.asSequence().map { (key, ranks) ->
            PatchStatsCount(
                keys = listOf(key.tierRange.name, key.eventBrawlStarsId, key.brawlerBrawlStarsId),
                counts = ranks.toList() + ranks.sum(),
            )
        }

    companion object {
        private const val MAX_RANK = 10
    }
}
