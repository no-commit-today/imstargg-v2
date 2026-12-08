package com.imstargg.batch.statistics.domain

import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.core.enums.CollectionEventModeType

/**
 * 쇼다운 봇 로비 규칙이 맞게 돌고 있는지 지켜보는 누적기. 유형(솔로·듀오·트리오)별로 센다.
 * 대상은 [StatsBotBattlePolicy.appliesTo] 를 만족하는 전투뿐이고, 적용 범위 밖 전투는 어느 지표에도 세지 않는다.
 *
 * 지표의 뜻(`docs/superpowers/specs/2026-11-06-stats-bot-battle-exclusion-design.md` 3.3,
 * 기본 이름·순위 불일치 지표는 `docs/superpowers/specs/2026-11-29-showdown-all-slot-stats-design.md` 3.5):
 * - 걸린 전투의 1위 비율이 문턱 미만이면 규칙이 실제 로비를 지우고 있다.
 * - 남은 전투의 1위 비율이 문턱 초과면 규칙이 봇을 놓치고 있다.
 * - 걸리는 비중은 로그만 남긴다. 날짜에 따라 솔로 18%p, 듀오 21%p, 트리오 22%p 까지 움직인다.
 * - 기본 이름 비율은 몰림 규칙에 걸린 로비에서 수집자 팀 밖이고 트로피가 2000 미만인 슬롯 중 이름이 기본 이름인 것의 비율이다.
 *   문턱 미만이면 봇의 표기가 바뀐 것이다.
 * - 기본 이름으로만 걸린 비중은 몰림 규칙에 걸리지 않은 로비 중 기본 이름 슬롯이 있는 것의 비율이다. 로그만 남긴다.
 * - 순위 불일치 비율은 대상 로비 중 수집자 팀의 순번 + 1 이 순위와 다른 것의 비율이다. 문턱 초과면 팀 순서가 순위가 아니다.
 *
 * 전투 날짜로 가르지 않는다. 대상은 기록된 전투 전부다(`docs/superpowers/specs/2026-11-29-showdown-all-slot-stats-design.md` 3.5).
 *
 * 최소 표본에 못 미친 지표는 경고를 판정하지 않고 요약에 "표본 부족" 으로 남는다.
 * 트리오의 남은 전투는 전투가 적은 날(기준선 아홉 날짜 중 10-28, 10-29) 최소 표본에 못 미쳐 판정을 건너뛴다.
 *
 * 정책의 판정 함수만 부른다. [record] 는 예외를 던지지 않는다. 스레드 안전하지 않다.
 */
class StatsBotLobbyMonitor : StatsBotMonitor<StatsRankBattle> {
    private val tallies = MODES.associateWith { Tally() }

    private class Tally {
        var flagged = 0L
        var flaggedFirst = 0L
        var remaining = 0L
        var remainingFirst = 0L
        var botLobbyNonCollectorSlots = 0L
        var botLobbyDefaultNameSlots = 0L
        var defaultNameOnlyLobbies = 0L
        var rankMismatches = 0L
    }

    private class ModeSpec(
        val type: CollectionEventModeType,
        val label: String,
        val flaggedWarnBelow: Double,
        val flaggedMinSample: Long,
        val remainingWarnAbove: Double,
        val remainingMinSample: Long,
    )

    override fun record(battle: StatsRankBattle) {
        if (!StatsBotBattlePolicy.appliesTo(battle)) return
        val type = CollectionEventModeType.find(BattleEventModeResultType.RANK, battle.teams.map { it.size }) ?: return
        val tally = tallies[type] ?: return
        val first = battle.battleRank == 1
        if (StatsBotBattlePolicy.isBotLobby(battle)) {
            tally.flagged++
            if (first) tally.flaggedFirst++
            battle.enemyTeams().flatten().filter { it.brawler.trophies < StatsBotBattlePolicy.BOT_TROPHY_LIMIT }.forEach {
                tally.botLobbyNonCollectorSlots++
                if (it.name == StatsBotBattlePolicy.DEFAULT_PLAYER_NAME) tally.botLobbyDefaultNameSlots++
            }
        } else {
            tally.remaining++
            if (first) tally.remainingFirst++
            if (StatsBotBattlePolicy.hasDefaultNamePlayer(battle)) tally.defaultNameOnlyLobbies++
        }
        if (!battle.rankMatchesTeamIndex()) tally.rankMismatches++
    }

    /** 솔로·듀오·트리오 순으로 모드마다 걸린 전투 1위 비율, 남은 전투 1위 비율, 걸리는 비중, 기본 이름 비율, 기본 이름으로만 걸린 비중, 순위 불일치 비율 순이다. */
    override fun metrics(): List<StatsBotMonitorMetric> =
        SPECS.flatMap { spec ->
            val tally = tallies.getValue(spec.type)
            listOf(
                StatsBotMonitorMetric(
                    name = "${spec.label} 걸린 전투 1위 비율",
                    count = tally.flaggedFirst,
                    total = tally.flagged,
                    warnBelow = spec.flaggedWarnBelow,
                    minSample = spec.flaggedMinSample,
                ),
                StatsBotMonitorMetric(
                    name = "${spec.label} 남은 전투 1위 비율",
                    count = tally.remainingFirst,
                    total = tally.remaining,
                    warnAbove = spec.remainingWarnAbove,
                    minSample = spec.remainingMinSample,
                ),
                StatsBotMonitorMetric(
                    name = "${spec.label} 걸리는 비중",
                    count = tally.flagged,
                    total = tally.flagged + tally.remaining,
                ),
                StatsBotMonitorMetric(
                    name = "${spec.label} 기본 이름 비율",
                    count = tally.botLobbyDefaultNameSlots,
                    total = tally.botLobbyNonCollectorSlots,
                    warnBelow = DEFAULT_NAME_WARN_BELOW,
                    minSample = DEFAULT_NAME_MIN_SAMPLE,
                ),
                StatsBotMonitorMetric(
                    name = "${spec.label} 기본 이름으로만 걸린 비중",
                    count = tally.defaultNameOnlyLobbies,
                    total = tally.remaining,
                ),
                StatsBotMonitorMetric(
                    name = "${spec.label} 순위 불일치 비율",
                    count = tally.rankMismatches,
                    total = tally.flagged + tally.remaining,
                    warnAbove = RANK_MISMATCH_WARN_ABOVE,
                    minSample = RANK_MISMATCH_MIN_SAMPLE,
                ),
            )
        }

    /** 요약 로그용 한 줄. 모드별 대상 수는 걸리는 비중의 표본, 걸린 수는 걸린 전투 1위 비율의 표본으로 찍힌다. */
    override fun summary(): String = metrics().joinToString(", ") { it.describe() }

    companion object {
        private val SPECS =
            listOf(
                // 걸린 전투 기준선 56.5 ~ 61.8%, 남은 전투 기준선 9.4 ~ 10.8%
                // 로비 키가 되면 실행당 표본이 약 30% 준다(같은 문서 3.5)
                ModeSpec(
                    type = CollectionEventModeType.SOLO_SHOWDOWN,
                    label = "솔로",
                    flaggedWarnBelow = 0.50,
                    flaggedMinSample = 1000,
                    remainingWarnAbove = 0.125,
                    remainingMinSample = 2000,
                ),
                // 걸린 전투 기준선 76.3 ~ 81.2%, 남은 전투 기준선 18.7 ~ 21.6%
                ModeSpec(
                    type = CollectionEventModeType.DUO_SHOWDOWN,
                    label = "듀오",
                    flaggedWarnBelow = 0.70,
                    flaggedMinSample = 500,
                    remainingWarnAbove = 0.24,
                    remainingMinSample = 700,
                ),
                // 걸린 전투 기준선 76.0 ~ 85.8%, 남은 전투 기준선 23.5 ~ 28.0%
                ModeSpec(
                    type = CollectionEventModeType.TRIO_SHOWDOWN,
                    label = "트리오",
                    flaggedWarnBelow = 0.70,
                    flaggedMinSample = 300,
                    remainingWarnAbove = 0.31,
                    remainingMinSample = 1000,
                ),
            )

        private const val DEFAULT_NAME_WARN_BELOW = 0.50
        private const val DEFAULT_NAME_MIN_SAMPLE = 1000L
        private const val RANK_MISMATCH_WARN_ABOVE = 0.01
        private const val RANK_MISMATCH_MIN_SAMPLE = 300L

        private val MODES = SPECS.map { it.type }
    }
}
