package com.imstargg.batch.statistics.domain

import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.support.datetime.toKoreaLocalDate
import java.time.Instant
import java.time.OffsetDateTime

private const val BATTLE_KEY = "battle-key"
private const val EVENT_BRAWL_STARS_ID = 1L
private const val EVENT_MAP = "test-map"
private val BATTLE_AT = OffsetDateTime.parse("2026-11-01T12:00:00+09:00").toInstant()

/** 태그 "#TAG$index", 브롤러 id = index, 브롤러 이름 "Brawler$index", 파워 11. [bannedBrawlerId] 가 있으면 밴된 브롤러 이름은 "Banned$id". */
internal fun collectionPlayer(
    index: Int,
    trophies: Int = 1000,
    name: String = "Player$index",
    tag: String = "#TAG$index",
    bannedBrawlerId: Long? = null,
): StatsBattleTeamPlayer =
    StatsBattleTeamPlayer(
        brawlStarsTag = tag,
        name = name,
        brawler =
            StatsBattleTeamPlayerBrawler(
                brawlStarsId = index.toLong(),
                name = "Brawler$index",
                power = 11,
                trophies = trophies,
            ),
        bannedBrawler = bannedBrawlerId?.let { StatsBattleTeamPlayerBannedBrawler(brawlStarsId = it, name = "Banned$it") },
    )

internal fun statsResultBattle(
    teams: List<List<StatsBattleTeamPlayer>>,
    result: String = BattleResult.VICTORY.code,
    type: String = BattleType.RANKED.code,
    eventModeBrawlStarsId: Long = 0L,
    playerBrawlStarsTag: String = teams.first().first().brawlStarsTag,
    starPlayerBrawlStarsTag: String? = null,
    battleKey: String = BATTLE_KEY,
    battleAt: Instant = BATTLE_AT,
    eventBrawlStarsId: Long = EVENT_BRAWL_STARS_ID,
    id: Long = 0L,
): StatsResultBattle =
    StatsResultBattle(
        header =
            StatsBattleHeader(
                id = id,
                battleKey = battleKey,
                battleAt = battleAt,
                battleDate = battleAt.toKoreaLocalDate(),
                eventBrawlStarsId = eventBrawlStarsId,
                eventModeBrawlStarsId = eventModeBrawlStarsId,
                eventMap = EVENT_MAP,
                eventMode = "",
                mode = "gemGrab",
                type = type,
                playerBrawlStarsTag = playerBrawlStarsTag,
                trophyChange = 0,
            ),
        teams = teams,
        result = result,
        starPlayerBrawlStarsTag = starPlayerBrawlStarsTag,
        duration = 0,
    )

/**
 * DB 에서 읽은 것처럼 id 가 있고 한 팀([teamSize] 명)에 같은 브롤러가 둘 든 결과 전투.
 */
internal fun statsResultBattleWithDuplicateBrawler(
    id: Long,
    teamSize: Int,
): StatsResultBattle {
    val team = (1 until teamSize).map { collectionPlayer(it) } + collectionPlayer(1, tag = "#TAG$teamSize")
    return statsResultBattle(listOf(team), id = id)
}

/** 위와 같은 고정값, mode "soloShowdown". */
internal fun statsRankBattle(
    teams: List<List<StatsBattleTeamPlayer>>,
    battleRank: Int = 1,
    type: String = BattleType.RANKED.code,
    eventModeBrawlStarsId: Long = 6L,
    playerBrawlStarsTag: String = teams.first().first().brawlStarsTag,
    battleKey: String = BATTLE_KEY,
    battleAt: Instant = BATTLE_AT,
    id: Long = 0L,
): StatsRankBattle =
    StatsRankBattle(
        header =
            StatsBattleHeader(
                id = id,
                battleKey = battleKey,
                battleAt = battleAt,
                battleDate = battleAt.toKoreaLocalDate(),
                eventBrawlStarsId = EVENT_BRAWL_STARS_ID,
                eventModeBrawlStarsId = eventModeBrawlStarsId,
                eventMap = EVENT_MAP,
                eventMode = "",
                mode = "soloShowdown",
                type = type,
                playerBrawlStarsTag = playerBrawlStarsTag,
                trophyChange = 0,
            ),
        teams = teams,
        battleRank = battleRank,
    )

/** 2×3 결과형. 수집자 팀은 인덱스 1 ~ 3(수집자는 #TAG1), 상대는 인덱스 4 ~ 6. 리스트는 각 팀원의 트로피다. */
internal fun threeVsThree(
    collectorTeam: List<Int>,
    enemies: List<Int>,
    result: String = BattleResult.VICTORY.code,
    type: String = BattleType.RANKED.code,
    eventModeBrawlStarsId: Long = 0L,
    enemyNames: List<String> = listOf("Player4", "Player5", "Player6"),
    battleKey: String = BATTLE_KEY,
    battleAt: Instant = BATTLE_AT,
    starPlayerBrawlStarsTag: String? = null,
): StatsResultBattle =
    statsResultBattle(
        teams =
            listOf(
                collectorTeam.mapIndexed { i, trophies -> collectionPlayer(1 + i, trophies) },
                enemies.mapIndexed { i, trophies -> collectionPlayer(index = 4 + i, trophies = trophies, name = enemyNames[i]) },
            ),
        result = result,
        type = type,
        eventModeBrawlStarsId = eventModeBrawlStarsId,
        starPlayerBrawlStarsTag = starPlayerBrawlStarsTag,
        battleKey = battleKey,
        battleAt = battleAt,
    )

/** 경쟁전 2×3. ranks · bans 는 슬롯 1 ~ 6 순서(앞 셋이 수집자 팀, 수집자는 #TAG1). 브롤러 id 는 슬롯 번호. bans 의 null 은 밴 값 없음. */
internal fun rankedThreeVsThree(
    ranks: List<Int>,
    bans: List<Long?>,
    type: String = BattleType.SOLO_RANKED.code,
    result: String = BattleResult.VICTORY.code,
    eventBrawlStarsId: Long = EVENT_BRAWL_STARS_ID,
    battleKey: String = BATTLE_KEY,
    battleAt: Instant = BATTLE_AT,
): StatsResultBattle {
    val players = (1..6).map { index -> collectionPlayer(index = index, trophies = ranks[index - 1], bannedBrawlerId = bans[index - 1]) }
    return statsResultBattle(
        teams = listOf(players.take(3), players.drop(3)),
        result = result,
        type = type,
        battleKey = battleKey,
        battleAt = battleAt,
        eventBrawlStarsId = eventBrawlStarsId,
    )
}

/** 쇼다운. teamTrophies 의 첫 팀이 수집자 팀이고 그 첫 팀원이 수집자(#TAG1)다. 슬롯 인덱스는 1 부터 팀 순서대로, [playerNames] 의 키가 그 인덱스다. 모드 ID 는 유형의 시드 값이다. */
internal fun showdown(
    modeType: CollectionEventModeType,
    teamTrophies: List<List<Int>>,
    battleRank: Int = 1,
    type: String = BattleType.RANKED.code,
    battleKey: String = BATTLE_KEY,
    battleAt: Instant = BATTLE_AT,
    playerNames: Map<Int, String> = emptyMap(),
): StatsRankBattle {
    var index = 0
    val teams =
        teamTrophies.map { team ->
            team.map { trophies ->
                index++
                collectionPlayer(index = index, trophies = trophies, name = playerNames[index] ?: "Player$index")
            }
        }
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
private fun showdownModeId(modeType: CollectionEventModeType): Long =
    when (modeType) {
        CollectionEventModeType.SOLO_SHOWDOWN -> 6L
        CollectionEventModeType.DUO_SHOWDOWN -> 9L
        CollectionEventModeType.TRIO_SHOWDOWN -> 38L
        CollectionEventModeType.RESULT_3VS3 -> error("쇼다운 유형이 아니다: $modeType")
    }
