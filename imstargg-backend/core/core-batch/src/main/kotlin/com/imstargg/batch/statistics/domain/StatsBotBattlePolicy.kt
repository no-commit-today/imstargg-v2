package com.imstargg.batch.statistics.domain

import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.core.enums.EnumCodeType

/**
 * 통계에서 뺄 매치메이킹 봇 전투의 판정 규칙. 전투를 [resultTeams]·[rankLobby] 로 한 번 파싱하고, 판정은 파싱한 값의 함수다.
 * 집계기는 [ResultTeams.isBotBattle]·[RankLobby.isBotLobby]·[RankLobby.hasDefaultNamePlayer] 를 부르고, 감시 누적기는 단계 함수를 함께 쓴다.
 *
 * - 3대3(결과형): 트로피전의 2×3 결과형 구성 전투에서 상대 세 명의 트로피가 모두 2000 미만이고 모두 수집자 팀 평균의 -75 이상 +25 미만이면 봇 전투다.
 * - 쇼다운(순위형): 솔로·듀오·트리오 쇼다운 유형의 팀 구성인 트로피전에서 수집자 팀을 뺀 팀 중 팀원 전원이 2000 미만인 팀에서, 폭 75 인 트로피 창 하나에 팀째로 드는 팀이
 *   솔로 5, 듀오 2, 트리오 2 이상이면 봇 로비다.
 *
 * 모두 순수 함수이고 예외를 던지지 않는다. 적용 범위 밖이면 파싱이 `null` 을 돌려준다. 판정은 범위 안의 전투만 받으므로,
 * 판정의 `false` 는 '범위 안이고 조건을 만족하지 않는다'는 뜻이다. 범위 밖 전투를 어떻게 다룰지는 호출부가 `null` 로 정한다.
 *
 * ## 근거
 * - 공식 매치메이킹 표가 봇 매치를 브롤러 트로피 0 ~ 1999 에서 켜고 2000 이상에서 끈다. 수집 승률의 치우침도 그 구간에만 있다.
 *   2000 미만 조건은 상대 세 명(쇼다운은 팀원 전원)에 건다. 없애면 2000 이상의 실제 전투가 빠진다.
 * - 3대3 창 [-75, +25) 는 새로 걸리는 전투의 약 95% 가 봇인 데까지 넓힌 값이다. 더 좁히면 봇이 남고, 더 넓히면 실제 전투가 걸린다.
 * - 쇼다운의 팀 수 임계값은 한 단계 낮추면 본인 2000 이상의 실제 로비가 많이 걸린다(솔로 4, 듀오 1). 창 폭 75 는 봇 무리의
 *   트로피 폭이 거의 다 75 미만이라서다. 슬롯이 아닌 팀으로 세는 것은 듀오·트리오 봇이 팀째로 들어와서다.
 * - 상대 쪽만 본다. 수집자 팀까지 보면 더 빠지는 전투가 진영 차를 줄이지 않고 실제 전투가 많다.
 * - 이름·태그·파워를 판정에 쓰지 않는다(봇의 표기가 2026년에 두 번 바뀌었다). 예외는 아래 기본 이름 판정이다.
 * - 모드 ID 가 아니라 팀 구성으로 유형을 정한다. 수집 모드 목록은 DB 에 있고 배치는 읽지 않는다
 *   (`docs/superpowers/specs/2026-11-13-stats-event-mode-db-design.md` 3.5).
 * - 원본 전투는 그대로 두고 집계 단계에서만 뺀다. 규칙이 추정이라 고친 뒤 다시 집계할 수 있어야 한다.
 * - 로비 단위로 맞추지 않는다. 같은 로비를 다른 수집자가 수집한 행은 경계에서 판정이 갈릴 수 있으나 드물다.
 *
 * 측정값과 변형 비교는 `docs/superpowers/specs/2026-11-06-stats-bot-battle-exclusion-design.md` 2장과 부록 C.1 ~ C.3 에 있다.
 *
 * ## 기본 이름 판정
 * [RankLobby.hasDefaultNamePlayer] 는 쇼다운 로비에 수집자가 아닌 슬롯 중 플레이어 이름이 [DEFAULT_PLAYER_NAME] 인 것이 있는지 본다.
 * 위 "이름을 판정에 쓰지 않는다"를 시작일 이후의 쇼다운 순위 집계에 한해 바꾼다. 3대3 과 시작일 이전 집계는 그대로 이름을 쓰지 않는다.
 * 전 슬롯을 세면 이름 없이는 봇 한두 명을 가릴 수 없어서다(`docs/superpowers/specs/2026-11-29-showdown-all-slot-stats-design.md` 결정 4·5).
 */
object StatsBotBattlePolicy {
    /**
     * 봇의 기본 표기. 브롤러 이름이 아니라 플레이어 이름(`name`)이다. 대소문자와 공백을 구분한다.
     * 2026년에 표기가 두 번 바뀌었으므로 3대3 판정에는 쓰지 않는다. 시작일 이후 쇼다운 순위 집계의 판정([RankLobby.hasDefaultNamePlayer])과 감시에 쓴다.
     */
    const val DEFAULT_PLAYER_NAME = "Brawler"

    /** 봇 슬롯의 트로피 상한(미만). 공식 규칙의 봇 매치 구간이다. */
    const val BOT_TROPHY_LIMIT = 2000

    /** 3대3 창의 하한(포함). 수집자 팀 평균 대비다. */
    const val TEAM_AVERAGE_WINDOW_LOWER = -75

    /** 3대3 창의 상한(제외). 수집자 팀 평균 대비다. */
    const val TEAM_AVERAGE_WINDOW_UPPER = 25

    /** 쇼다운 몰림 창의 폭. */
    const val CLUSTER_WIDTH = 75

    /** 솔로 쇼다운에서 몰린 팀 수가 이 값 이상이면 봇 로비다. */
    const val SOLO_SHOWDOWN_CLUSTER_THRESHOLD = 5

    /** 듀오 쇼다운에서 몰린 팀 수가 이 값 이상이면 봇 로비다. */
    const val DUO_SHOWDOWN_CLUSTER_THRESHOLD = 2

    /** 트리오 쇼다운에서 몰린 팀 수가 이 값 이상이면 봇 로비다. */
    const val TRIO_SHOWDOWN_CLUSTER_THRESHOLD = 2

    private const val RESULT_TEAM_SIZE = 3

    /**
     * 3대3 적용 범위의 전투를 파싱한다. 범위(트로피전, 2×3 결과형 팀 구성, 수집자 슬롯 정확히 하나) 밖이면 `null`.
     */
    fun resultTeams(battle: StatsResultBattle): ResultTeams? {
        if (!isTrophyBattle(battle)) return null
        CollectionEventModeType.find(BattleEventModeResultType.RESULT, battle.teams.map { it.size }) ?: return null
        if (!hasSingleCollectorSlot(battle)) return null
        return ResultTeams(
            collector = battle.playerTeams().single(),
            enemies = battle.enemyTeams().single(),
        )
    }

    /**
     * 쇼다운 적용 범위의 전투를 파싱한다. 범위(트로피전, 솔로·듀오·트리오 쇼다운의 정해진 팀 구성, 수집자 슬롯 정확히 하나) 밖이면 `null`.
     */
    fun rankLobby(battle: StatsRankBattle): RankLobby? {
        if (!isTrophyBattle(battle)) return null
        val type = CollectionEventModeType.find(BattleEventModeResultType.RANK, battle.teams.map { it.size }) ?: return null
        val threshold =
            when (type) {
                CollectionEventModeType.SOLO_SHOWDOWN -> SOLO_SHOWDOWN_CLUSTER_THRESHOLD
                CollectionEventModeType.DUO_SHOWDOWN -> DUO_SHOWDOWN_CLUSTER_THRESHOLD
                CollectionEventModeType.TRIO_SHOWDOWN -> TRIO_SHOWDOWN_CLUSTER_THRESHOLD
                CollectionEventModeType.RESULT_3VS3 -> return null
            }
        if (!hasSingleCollectorSlot(battle)) return null
        return RankLobby(
            type = type,
            enemyTeams = battle.enemyTeams(),
            nonCollectorPlayers = battle.teams.flatten().filter { it.brawlStarsTag != battle.playerBrawlStarsTag },
            threshold = threshold,
        )
    }

    /** 3대3 적용 범위 안의 전투. [resultTeams] 만 만든다. */
    class ResultTeams internal constructor(
        val collector: List<StatsBattleTeamPlayer>,
        val enemies: List<StatsBattleTeamPlayer>,
    ) {
        /** 상대 세 명 모두 2000 미만. */
        fun enemiesBelowBotLimit(): Boolean = enemies.all { it.brawler.trophies < BOT_TROPHY_LIMIT }

        /**
         * 상대 세 명 모두 수집자 팀 평균 창 안. [enemiesBelowBotLimit] 과 무관하게 판정한다.
         *
         * 수집자 팀 트로피 합 S 와 상대 트로피 t 에 대해 `3·t ≥ S + 3·하한` 이고 `3·t < S + 3·상한` 이다. 평균을 정수 나눗셈으로 내면
         * 경계에서 측정과 달라지므로 정수 비교식으로 고정한다.
         */
        fun enemiesInTeamAverageWindow(): Boolean {
            val collectorSum = collector.sumOf { it.brawler.trophies }
            return enemies.all {
                val tripled = RESULT_TEAM_SIZE * it.brawler.trophies
                tripled >= collectorSum + RESULT_TEAM_SIZE * TEAM_AVERAGE_WINDOW_LOWER &&
                    tripled < collectorSum + RESULT_TEAM_SIZE * TEAM_AVERAGE_WINDOW_UPPER
            }
        }

        /** 3대3 봇 전투 여부. 두 판정을 모두 만족해야 한다. */
        fun isBotBattle(): Boolean = enemiesBelowBotLimit() && enemiesInTeamAverageWindow()
    }

    /** 쇼다운 적용 범위 안의 로비. [rankLobby] 만 만든다. */
    class RankLobby internal constructor(
        val type: CollectionEventModeType,
        val enemyTeams: List<List<StatsBattleTeamPlayer>>,
        private val nonCollectorPlayers: List<StatsBattleTeamPlayer>,
        private val threshold: Int,
    ) {
        /** 봇 로비 여부. 몰린 팀 수가 그 모드의 임계값 이상이어야 한다. */
        fun isBotLobby(): Boolean {
            val qualified = enemyTeams.filter { team -> team.all { it.brawler.trophies < BOT_TROPHY_LIMIT } }
            val clusteredTeams =
                qualified.maxOfOrNull { anchor ->
                    val windowStart = anchor.minOf { it.brawler.trophies }
                    qualified.count { team ->
                        team.minOf { it.brawler.trophies } >= windowStart &&
                            team.maxOf { it.brawler.trophies } < windowStart + CLUSTER_WIDTH
                    }
                } ?: 0
            return clusteredTeams >= threshold
        }

        /** 수집자가 아닌 슬롯(수집자의 팀원 포함) 중 이름이 [DEFAULT_PLAYER_NAME] 인 것이 있는지. 트로피는 보지 않는다. */
        fun hasDefaultNamePlayer(): Boolean = nonCollectorPlayers.any { it.name == DEFAULT_PLAYER_NAME }
    }

    private fun isTrophyBattle(battle: StatsBattle): Boolean = EnumCodeType.findByCode<BattleType>(battle.type) == BattleType.RANKED

    /** 수집자 팀이 정확히 한 팀이고, 전 슬롯 중 수집자 태그가 정확히 하나다. */
    private fun hasSingleCollectorSlot(battle: StatsBattle): Boolean =
        battle.playerTeams().size == 1 &&
            battle.teams.flatten().count { it.brawlStarsTag == battle.playerBrawlStarsTag } == 1
}
