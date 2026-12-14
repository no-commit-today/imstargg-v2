package com.imstargg.worker.brawlstars.domain.collection

import java.time.Instant

/**
 * 필터 없이 받은 전투 하나. 값은 공식 API 응답에서 읽은 그대로이고 응답에 없는 값은 null 이다.
 *
 * [teamPlayers] 는 브롤러 하나에 한 줄이다. 플레이어마다 브롤러 순번이 0부터 빈틈없어야 한다.
 */
data class CollectionFullBattle(
    val battleKey: String,
    val battleAt: Instant,
    val eventBrawlStarsId: Long,
    val eventModeBrawlStarsId: Long,
    val eventMode: String,
    val eventMap: String?,
    val mode: String?,
    val type: String?,
    val result: String?,
    val battleRank: Int?,
    val duration: Int?,
    val trophyChange: Int?,
    val starPlayerBrawlStarsTag: String?,
    val levelBrawlStarsId: Int?,
    val levelName: String?,
    /** 어느 플레이어든 브롤러를 배열로 받았으면 참이다. */
    val hasBrawlerList: Boolean,
    /** 이 전투를 받은 호출의 수집자 태그. */
    val playerBrawlStarsTag: String,
    val teamPlayers: List<CollectionFullBattleTeamPlayer>,
) {
    init {
        require(teamPlayers.isNotEmpty()) { "팀원 줄이 없는 전투는 만들 수 없다. battleKey=$battleKey" }
        teamPlayers
            .groupBy { it.teamIdx to it.playerIdx }
            .forEach { (coordinate, players) ->
                require(players.map { it.brawlerIdx }.sorted() == players.indices.toList()) {
                    "플레이어마다 브롤러 순번은 0부터 빈틈없다. battleKey=$battleKey, (teamIdx, playerIdx)=$coordinate"
                }
            }
    }
}
