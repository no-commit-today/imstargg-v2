package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.client.brawlstars.response.BattleResponse
import com.imstargg.client.brawlstars.response.BattleResultBrawlerResponse
import com.imstargg.client.brawlstars.response.BattleResultPlayerResponse
import com.imstargg.infrastructure.db.core.brawlstars.collection.BattleKeyEmbedded
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattle
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleBannedBrawler
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleTeamPlayer
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleTeamPlayerStats

/**
 * 공식 API 의 전투 응답 하나를 필터 없이 전체 수집 전투로 만든다. 응답에 없는 값은 null 로 둔다.
 *
 * 만들 수 없는 응답(팀도 플레이어도 없거나 비었다, 브롤러가 없거나 빈 배열이다)은 [IllegalArgumentException] 을 던진다.
 * 팀원 줄 없는 헤더가 생기지 않도록 빈 목록도 없는 것으로 본다.
 */
class CollectionFullBattleBuilder(
    private val playerBrawlStarsTag: String,
    private val battleResponse: BattleResponse,
) {
    fun build(): CollectionFullBattle {
        val teams = getBattleTeamList()
        val battle = battleResponse.battle
        val event = battleResponse.event
        val battleAt = battleResponse.battleTime.toInstant()
        return CollectionFullBattle(
            battleKey = BattleKeyEmbedded.create(battleAt, teams.flatten().map { it.tag }).value,
            battleAt = battleAt,
            eventBrawlStarsId = event.id,
            eventModeBrawlStarsId = event.modeId.toLong(),
            eventMode = event.mode,
            eventMap = event.map,
            mode = battle.mode,
            type = battle.type,
            result = battle.result,
            battleRank = battle.rank,
            duration = battle.duration,
            trophyChange = battle.trophyChange,
            starPlayerBrawlStarsTag = battle.starPlayer?.tag,
            levelBrawlStarsId = battle.level?.id,
            levelName = battle.level?.name,
            hasBrawlerList = teams.flatten().any { it.brawler == null },
            playerBrawlStarsTag = playerBrawlStarsTag,
            teamPlayers = buildTeamPlayers(teams),
        )
    }

    /** 팀이 없으면 플레이어마다 한 명짜리 팀으로 본다. `teams` 가 있으면 비었어도 `players` 로 넘어가지 않는다. */
    private fun getBattleTeamList(): List<List<BattleResultPlayerResponse>> {
        val teams =
            battleResponse.battle.teams
                ?: battleResponse.battle.players?.map { listOf(it) }
                ?: throw IllegalArgumentException("플레이어 정보가 없습니다. battleResponse=$battleResponse")
        require(teams.isNotEmpty() && teams.none { it.isEmpty() }) { "빈 팀이 있습니다. battleResponse=$battleResponse" }
        return teams
    }

    private fun buildTeamPlayers(teams: List<List<BattleResultPlayerResponse>>): List<CollectionFullBattleTeamPlayer> =
        teams.flatMapIndexed { teamIdx, team ->
            team.flatMapIndexed { playerIdx, player ->
                getPlayerBrawlers(player).mapIndexed { brawlerIdx, brawler ->
                    CollectionFullBattleTeamPlayer(
                        teamIdx = teamIdx,
                        playerIdx = playerIdx,
                        brawlerIdx = brawlerIdx,
                        brawlStarsTag = player.tag,
                        name = player.name,
                        brawlerBrawlStarsId = brawler.id,
                        brawlerName = brawler.name,
                        brawlerPower = brawler.power,
                        brawlerTrophies = brawler.trophies,
                        brawlerTrophyChange = brawler.trophyChange,
                        stats = if (brawlerIdx == 0) buildStats(player) else null,
                        bannedBrawler = if (brawlerIdx == 0) buildBannedBrawler(player) else null,
                    )
                }
            }
        }

    private fun getPlayerBrawlers(player: BattleResultPlayerResponse): List<BattleResultBrawlerResponse> {
        val brawlers =
            player.brawler?.let { listOf(it) }
                ?: player.brawlers
                ?: throw IllegalArgumentException("브롤러 정보가 없습니다. player=$player battleResponse=$battleResponse")
        require(brawlers.isNotEmpty()) { "브롤러 목록이 비었습니다. player=$player battleResponse=$battleResponse" }
        return brawlers
    }

    /** 종류가 없거나 빈 문자열인 모드 수치는 값의 뜻을 알 수 없어 종류와 값을 모두 없는 것으로 본다. */
    private fun buildStats(player: BattleResultPlayerResponse): CollectionFullBattleTeamPlayerStats? {
        val stats = player.stats ?: return null
        val modeStat = stats.modeStat?.takeIf { !it.type.isNullOrEmpty() }
        return CollectionFullBattleTeamPlayerStats(
            kills = stats.kills,
            deaths = stats.deaths,
            damageDealt = stats.damageDealt,
            healing = stats.healing,
            damageTaken = stats.damageTaken,
            modeStatType = modeStat?.type,
            modeStatValue = modeStat?.value,
        )
    }

    /** 번호가 0 인 밴(빈 객체)은 밴이 없는 것으로 본다. 브롤러 번호는 0 이 될 수 없다. 이름은 없으면 null 로 둔다. */
    private fun buildBannedBrawler(player: BattleResultPlayerResponse): CollectionFullBattleBannedBrawler? {
        val bannedBrawler = player.bannedBrawler?.takeIf { it.id != 0L } ?: return null
        return CollectionFullBattleBannedBrawler(brawlStarsId = bannedBrawler.id, name = bannedBrawler.name)
    }
}
