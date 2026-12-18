package com.imstargg.batch.brawlstars.implement.collection

import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayer
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayerBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionFullBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionFullBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionFullBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import java.time.Instant
import java.time.LocalDate

/**
 * 팀원 태그만 정해 수집 전투를 저장한다. 팀원은 [TeamsStorage] 에 따라 헤더의 teams 문서, 팀원 행 테이블, 또는 어디에도 두지 않는다.
 * 태그 외의 값은 고정이다. n 번째 팀원(1부터)의 이름은 "alpha{n}", 브롤러 id 는 n 이다.
 * 전체 수집 전투에서 브롤러 순번 k 의 id 는 10n+k 다. 전체 수집 전투는 헤더를 저장소로, 팀원 행을 [CollectionBattleTeamPlayerJdbcRepository.saveAllFullBattleTeamPlayers] 로 넣는다.
 */
class CollectionBattleTestSupport(
    private val resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    private val rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository,
    private val fullBattleJpaRepository: CollectionFullBattleJpaRepository,
) {
    enum class TeamsStorage { DOCUMENT, ROWS, NONE }

    fun saveResultBattle(
        battleKey: String,
        teams: List<List<String>>,
        storage: TeamsStorage,
        battleAt: Instant = BATTLE_AT,
    ): CollectionResultBattleEntity {
        val saved =
            resultBattleJpaRepository.saveAndFlush(
                CollectionResultBattleEntity(
                    battleKey = battleKey,
                    battleAt = battleAt,
                    eventBrawlStarsId = EVENT_BRAWL_STARS_ID,
                    eventModeBrawlStarsId = 0L,
                    eventMap = EVENT_MAP,
                    mode = "gemGrab",
                    type = BattleType.RANKED.code,
                    playerBrawlStarsTag = teams.first().first(),
                    teams = documentOf(teams).takeIf { storage == TeamsStorage.DOCUMENT },
                    starPlayerBrawlStarsTag = null,
                    result = BattleResult.VICTORY.code,
                ),
            )
        if (storage == TeamsStorage.ROWS) {
            teamPlayerRepository.saveAll(
                CollectionBattleTeamPlayerTable.RESULT,
                rowsOf(battleId = saved.id!!, battleDate = saved.battleDate, teams = teams),
            )
        }
        return saved
    }

    fun saveRankBattle(
        battleKey: String,
        teams: List<List<String>>,
        storage: TeamsStorage,
        battleAt: Instant = BATTLE_AT,
    ): CollectionRankBattleEntity {
        val saved =
            rankBattleJpaRepository.saveAndFlush(
                CollectionRankBattleEntity(
                    battleKey = battleKey,
                    battleAt = battleAt,
                    eventBrawlStarsId = EVENT_BRAWL_STARS_ID,
                    eventModeBrawlStarsId = 6L,
                    eventMap = EVENT_MAP,
                    mode = "soloShowdown",
                    type = BattleType.RANKED.code,
                    playerBrawlStarsTag = teams.first().first(),
                    teams = documentOf(teams).takeIf { storage == TeamsStorage.DOCUMENT },
                    battleRank = 1,
                ),
            )
        if (storage == TeamsStorage.ROWS) {
            teamPlayerRepository.saveAll(
                CollectionBattleTeamPlayerTable.RANK,
                rowsOf(battleId = saved.id!!, battleDate = saved.battleDate, teams = teams),
            )
        }
        return saved
    }

    /**
     * 전체 수집 전투를 넣는다. 플레이어마다 브롤러 [brawlerCount] 개의 행(순번 0 부터)을 넣고, 0 이면 헤더만 넣는다.
     */
    fun saveFullBattle(
        battleKey: String,
        teams: List<List<String>>,
        battleAt: Instant = BATTLE_AT,
        brawlerCount: Int = 1,
    ): CollectionFullBattleEntity {
        require(brawlerCount >= 0) { "brawlerCount 는 0 이상이다. brawlerCount=$brawlerCount" }
        val saved =
            fullBattleJpaRepository.saveAndFlush(
                CollectionFullBattleEntity(
                    battleKey = battleKey,
                    battleAt = battleAt,
                    eventBrawlStarsId = EVENT_BRAWL_STARS_ID,
                    eventModeBrawlStarsId = 24L,
                    eventMode = "duels",
                    eventMap = EVENT_MAP,
                    mode = "duels",
                    type = BattleType.RANKED.code,
                    result = BattleResult.VICTORY.code,
                    battleRank = null,
                    duration = null,
                    trophyChange = null,
                    starPlayerBrawlStarsTag = null,
                    levelBrawlStarsId = null,
                    levelName = null,
                    hasBrawlerList = brawlerCount > 1,
                    playerBrawlStarsTag = teams.first().first(),
                ),
            )
        teamPlayerRepository.saveAllFullBattleTeamPlayers(
            fullRowsOf(battleId = saved.id!!, battleDate = saved.battleDate, teams = teams, brawlerCount = brawlerCount),
        )
        return saved
    }

    private fun fullRowsOf(
        battleId: Long,
        battleDate: LocalDate,
        teams: List<List<String>>,
        brawlerCount: Int,
    ): List<CollectionFullBattleTeamPlayerRow> =
        numbered(teams) { teamIdx, playerIdx, index, tag ->
            (0 until brawlerCount).map { brawlerIdx ->
                CollectionFullBattleTeamPlayerRow(
                    battleDate = battleDate,
                    battleId = battleId,
                    teamIdx = teamIdx,
                    playerIdx = playerIdx,
                    brawlerIdx = brawlerIdx,
                    brawlStarsTag = tag,
                    name = "alpha$index",
                    brawlerBrawlStarsId = (index * 10 + brawlerIdx).toLong(),
                    brawlerName = "Brawler$index",
                    brawlerPower = 11,
                    brawlerTrophies = 1000,
                    brawlerTrophyChange = null,
                )
            }
        }.flatten().flatten()

    private fun documentOf(teams: List<List<String>>): List<List<CollectionBattleEntityTeamPlayer>> =
        numbered(teams) { _, _, index, tag ->
            CollectionBattleEntityTeamPlayer(
                brawlStarsTag = tag,
                name = "alpha$index",
                brawler =
                    CollectionBattleEntityTeamPlayerBrawler(
                        brawlStarsId = index.toLong(),
                        name = "Brawler$index",
                        power = 11,
                        trophies = 1000,
                    ),
            )
        }

    private fun rowsOf(
        battleId: Long,
        battleDate: LocalDate,
        teams: List<List<String>>,
    ): List<CollectionBattleTeamPlayerRow> =
        numbered(teams) { teamIdx, playerIdx, index, tag ->
            CollectionBattleTeamPlayerRow(
                battleDate = battleDate,
                battleId = battleId,
                teamIdx = teamIdx,
                playerIdx = playerIdx,
                brawlStarsTag = tag,
                name = "alpha$index",
                brawlerBrawlStarsId = index.toLong(),
                brawlerName = "Brawler$index",
                brawlerPower = 11,
                brawlerTrophies = 1000,
                brawlerTrophyChange = 0,
                stats = null,
                bannedBrawler = null,
            )
        }.flatten()

    private fun <T> numbered(
        teams: List<List<String>>,
        transform: (teamIdx: Int, playerIdx: Int, index: Int, tag: String) -> T,
    ): List<List<T>> {
        var index = 0
        return teams.mapIndexed { teamIdx, team ->
            team.mapIndexed { playerIdx, tag -> transform(teamIdx, playerIdx, ++index, tag) }
        }
    }

    companion object {
        private const val EVENT_BRAWL_STARS_ID = 1L
        private const val EVENT_MAP = "test-map"
        private val BATTLE_AT = Instant.parse("2026-11-01T03:00:00Z")
    }
}
