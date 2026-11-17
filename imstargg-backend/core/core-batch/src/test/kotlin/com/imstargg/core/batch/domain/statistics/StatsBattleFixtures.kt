package com.imstargg.core.batch.domain.statistics

import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.StatsEventModeType
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleEntityTeamPlayer
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleEntityTeamPlayerBrawler
import com.imstargg.infrastructure.db.core.statistics.battle.StatsRankBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.StatsResultBattleEntity
import org.springframework.test.util.ReflectionTestUtils
import java.time.Instant
import java.time.OffsetDateTime

private const val BATTLE_KEY = "battle-key"
private const val EVENT_BRAWL_STARS_ID = 1L
private const val EVENT_MAP = "test-map"
private val BATTLE_AT = OffsetDateTime.parse("2026-11-01T12:00:00+09:00").toInstant()

/** 태그 "#TAG$index", 브롤러 id = index, 브롤러 이름 "Brawler$index", 파워 11. */
internal fun statsPlayer(
    index: Int,
    trophies: Int = 1000,
    name: String = "Player$index",
    tag: String = "#TAG$index",
): StatsBattleEntityTeamPlayer =
    StatsBattleEntityTeamPlayer(
        brawlStarsTag = tag,
        name = name,
        brawler =
            StatsBattleEntityTeamPlayerBrawler(
                brawlStarsId = index.toLong(),
                name = "Brawler$index",
                power = 11,
                trophies = trophies,
            ),
    )

/** battleKey "battle-key", battleAt 2026-11-01T12:00+09:00, eventBrawlStarsId 1, eventMap "test-map", mode "gemGrab". */
internal fun statsResultBattle(
    teams: List<List<StatsBattleEntityTeamPlayer>>,
    result: String = BattleResult.VICTORY.code,
    type: String = BattleType.RANKED.code,
    eventModeBrawlStarsId: Long = 0L,
    playerBrawlStarsTag: String = teams.first().first().brawlStarsTag,
    starPlayerBrawlStarsTag: String? = null,
    battleKey: String = BATTLE_KEY,
    battleAt: Instant = BATTLE_AT,
    eventBrawlStarsId: Long = EVENT_BRAWL_STARS_ID,
): StatsResultBattleEntity =
    StatsResultBattleEntity(
        battleKey = battleKey,
        battleAt = battleAt,
        eventBrawlStarsId = eventBrawlStarsId,
        eventModeBrawlStarsId = eventModeBrawlStarsId,
        eventMap = EVENT_MAP,
        mode = "gemGrab",
        type = type,
        playerBrawlStarsTag = playerBrawlStarsTag,
        teams = teams,
        starPlayerBrawlStarsTag = starPlayerBrawlStarsTag,
        result = result,
    )

/**
 * DB 에서 읽은 것처럼 id 가 있고 한 팀([teamSize] 명)에 같은 브롤러가 둘 든 결과 전투.
 * JPA 가 읽을 때는 생성자 검증(BaseStatsBattleEntity init)이 돌지 않아 이런 전투가 집계기까지 온다.
 * 생성자로는 만들 수 없어, 검증을 지난 뒤 팀의 마지막 플레이어를 1번 브롤러로 바꾼다.
 */
internal fun statsResultBattleWithDuplicateBrawler(
    id: Long,
    teamSize: Int,
): StatsResultBattleEntity {
    val team = (1..teamSize).map { statsPlayer(it) }.toMutableList()
    val battle = statsResultBattle(listOf(team))
    ReflectionTestUtils.setField(battle, "id", id)
    team[teamSize - 1] = statsPlayer(1, tag = "#TAG$teamSize")
    return battle
}

/** 위와 같은 고정값, mode "soloShowdown". */
internal fun statsRankBattle(
    teams: List<List<StatsBattleEntityTeamPlayer>>,
    battleRank: Int = 1,
    type: String = BattleType.RANKED.code,
    eventModeBrawlStarsId: Long = 6L,
    playerBrawlStarsTag: String = teams.first().first().brawlStarsTag,
    battleKey: String = BATTLE_KEY,
    battleAt: Instant = BATTLE_AT,
): StatsRankBattleEntity =
    StatsRankBattleEntity(
        battleKey = battleKey,
        battleAt = battleAt,
        eventBrawlStarsId = EVENT_BRAWL_STARS_ID,
        eventModeBrawlStarsId = eventModeBrawlStarsId,
        eventMap = EVENT_MAP,
        mode = "soloShowdown",
        type = type,
        playerBrawlStarsTag = playerBrawlStarsTag,
        teams = teams,
        battleRank = battleRank,
    )

/** 2×3 결과형. 수집자 팀은 인덱스 1 ~ 3(수집자는 #TAG1), 상대는 인덱스 4 ~ 6. 리스트는 각 팀원의 트로피다. */
internal fun threeVsThree(
    collectorTeam: List<Int>,
    opponents: List<Int>,
    result: String = BattleResult.VICTORY.code,
    type: String = BattleType.RANKED.code,
    eventModeBrawlStarsId: Long = 0L,
    opponentNames: List<String> = listOf("Player4", "Player5", "Player6"),
    battleKey: String = BATTLE_KEY,
    battleAt: Instant = BATTLE_AT,
    starPlayerBrawlStarsTag: String? = null,
): StatsResultBattleEntity =
    statsResultBattle(
        teams =
            listOf(
                collectorTeam.mapIndexed { i, trophies -> statsPlayer(1 + i, trophies) },
                opponents.mapIndexed { i, trophies -> statsPlayer(4 + i, trophies, name = opponentNames[i]) },
            ),
        result = result,
        type = type,
        eventModeBrawlStarsId = eventModeBrawlStarsId,
        starPlayerBrawlStarsTag = starPlayerBrawlStarsTag,
        battleKey = battleKey,
        battleAt = battleAt,
    )

/** 쇼다운. teamTrophies 의 첫 팀이 수집자 팀이고 그 첫 팀원이 수집자(#TAG1)다. 슬롯 인덱스는 1 부터 팀 순서대로. 모드 ID 는 유형의 시드 값이다. */
internal fun showdown(
    modeType: StatsEventModeType,
    teamTrophies: List<List<Int>>,
    battleRank: Int = 1,
    type: String = BattleType.RANKED.code,
    battleKey: String = BATTLE_KEY,
    battleAt: Instant = BATTLE_AT,
): StatsRankBattleEntity {
    var index = 0
    val teams = teamTrophies.map { team -> team.map { trophies -> statsPlayer(++index, trophies) } }
    return statsRankBattle(
        teams = teams,
        battleRank = battleRank,
        type = type,
        eventModeBrawlStarsId = showdownModeId(modeType),
        battleKey = battleKey,
        battleAt = battleAt,
    )
}

/** 시드의 쇼다운 모드 ID. 수집 모드 목록은 DB 에 있어 배치 코드에는 없으므로 테스트가 값을 직접 안다. */
private fun showdownModeId(modeType: StatsEventModeType): Long =
    when (modeType) {
        StatsEventModeType.SOLO_SHOWDOWN -> 6L
        StatsEventModeType.DUO_SHOWDOWN -> 9L
        StatsEventModeType.TRIO_SHOWDOWN -> 38L
        StatsEventModeType.RESULT_3VS3 -> error("쇼다운 유형이 아니다: $modeType")
    }
