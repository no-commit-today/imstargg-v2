package com.imstargg.batch.brawlstars.implement.collection

import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayer
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayerBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import java.time.Instant
import java.time.LocalDate

/**
 * 팀원 태그만 정해 수집 전투를 저장한다. 팀원은 [TeamsStorage] 에 따라 헤더의 teams 문서, 팀원 행 테이블, 또는 어디에도 두지 않는다.
 * 태그 외의 값은 고정이다. n 번째 팀원(1부터)의 이름은 "alpha{n}", 브롤러 id 는 n 이다.
 */
class CollectionBattleTestSupport(
    private val resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    private val rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository,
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
            teamPlayerRepository.saveAll(CollectionBattleTeamPlayerTable.RESULT, rowsOf(saved.id!!, saved.battleDate, teams))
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
            teamPlayerRepository.saveAll(CollectionBattleTeamPlayerTable.RANK, rowsOf(saved.id!!, saved.battleDate, teams))
        }
        return saved
    }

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
