package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.CoreWorkerContextTest
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionFullBattleJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.support.datetime.KOREA_ZONE
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattle
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleBannedBrawler
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleTeamPlayer
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleTeamPlayerStats
import com.ninjasquad.springmockk.MockkSpyBean
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.assertj.core.api.Assertions.tuple
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Clock
import java.time.Duration
import java.time.Instant

class CollectionFullBattleWriterTest(
    private val sut: CollectionFullBattleWriter,
    private val repository: CollectionFullBattleJpaRepository,
    private val clock: Clock,
    private val jdbcTemplate: JdbcTemplate,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    @MockkSpyBean
    private lateinit var teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository

    private val recentBattleAt: Instant = clock.instant().minus(Duration.ofHours(1))

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `통계 수집의 필터에 걸리는 전투도 저장한다`() {
        // given
        val mirrorPlayers =
            threeVsThree().map { if (it.teamIdx == 1 && it.playerIdx == 0) it.copy(brawlerBrawlStarsId = 16000000L) else it }
        val battles =
            listOf(
                aBattle(battleKey = "friendly", type = "friendly"),
                aBattle(battleKey = "mirror", teamPlayers = mirrorPlayers),
                aBattle(battleKey = "low-trophies", teamPlayers = threeVsThree(brawlerTrophies = 500)),
                aBattle(battleKey = "low-ranked", type = "soloRanked", teamPlayers = threeVsThree(brawlerTrophies = 10)),
                aBattle(battleKey = "unknown-mode", eventModeBrawlStarsId = 999L, eventMode = "unknownMode"),
                aBattle(battleKey = "no-type", type = null),
                aBattle(battleKey = "no-map", eventMap = null),
            )

        // when
        sut.write(battles)

        // then
        assertThat(repository.findAll().map { it.battleKey })
            .containsExactlyInAnyOrder("friendly", "mirror", "low-trophies", "low-ranked", "unknown-mode", "no-type", "no-map")
        assertThat(countRows("collection_full_battle_team_player")).isEqualTo(7L * 6)
    }

    @Test
    fun `7일이 지난 전투는 저장하지 않는다`() {
        // given
        val now = Instant.parse("2026-12-14T03:00:00Z")
        val writer =
            CollectionFullBattleWriter(
                clock = Clock.fixed(now, KOREA_ZONE),
                repository = repository,
                teamPlayerRepository = teamPlayerRepository,
            )
        val sevenDaysAgo = now.minus(Duration.ofDays(7))

        // when
        val overSevenDays = writer.write(listOf(aBattle(battleKey = "over", battleAt = sevenDaysAgo.minusSeconds(1))))
        val exactlySevenDays = writer.write(listOf(aBattle(battleKey = "exact", battleAt = sevenDaysAgo)))
        val underSevenDays = writer.write(listOf(aBattle(battleKey = "under", battleAt = sevenDaysAgo.plusSeconds(1))))

        // then
        assertThat(overSevenDays).isZero()
        assertThat(exactlySevenDays).isZero()
        assertThat(underSevenDays).isEqualTo(1)
        assertThat(repository.findAll().map { it.battleKey }).containsExactly("under")
    }

    @Test
    fun `이미 있는 전투는 다시 넣지 않는다`() {
        // given
        sut.write(listOf(aBattle(battleKey = "battle-key", playerBrawlStarsTag = "#A1")))

        // when
        val actual = sut.write(listOf(aBattle(battleKey = "battle-key", playerBrawlStarsTag = "#B1")))

        // then
        assertThat(actual).isZero()
        assertThat(repository.findAll())
            .singleElement()
            .extracting { it.playerBrawlStarsTag }
            .isEqualTo("#A1")
        assertThat(countRows("collection_full_battle_team_player")).isEqualTo(6)
    }

    @Test
    fun `한 호출에 같은 전투가 두 번 있어도 한 줄이다`() {
        // given
        val battles =
            listOf(
                aBattle(battleKey = "battle-key", playerBrawlStarsTag = "#A1"),
                aBattle(battleKey = "battle-key", playerBrawlStarsTag = "#B1"),
            )

        // when
        sut.write(battles)

        // then
        assertThat(repository.findAll())
            .singleElement()
            .extracting { it.playerBrawlStarsTag }
            .isEqualTo("#A1")
        assertThat(countRows("collection_full_battle_team_player")).isEqualTo(6)
    }

    @Test
    fun `듀얼 한 판은 팀원 줄 여섯으로 저장된다`() {
        // given
        val duelPlayers =
            (0..1).flatMap { teamIdx ->
                (0..2).map { brawlerIdx ->
                    aTeamPlayer(
                        teamIdx = teamIdx,
                        playerIdx = 0,
                        brawlerIdx = brawlerIdx,
                        brawlerBrawlStarsId = 16000000L + teamIdx * 3 + brawlerIdx,
                        stats = if (brawlerIdx == 0) aStats(modeStatType = "duelWins", modeStatValue = teamIdx) else null,
                        bannedBrawler =
                            if (brawlerIdx ==
                                0
                            ) {
                                CollectionFullBattleBannedBrawler(brawlStarsId = 16000010L, name = null)
                            } else {
                                null
                            },
                    )
                }
            }
        val battle =
            aBattle(
                battleKey = "duel",
                eventModeBrawlStarsId = 24L,
                eventMode = "duels",
                mode = "duels",
                hasBrawlerList = true,
                teamPlayers = duelPlayers,
            )

        // when
        sut.write(listOf(battle))

        // then
        val header = repository.findAll().single()
        assertThat(header.hasBrawlerList).isTrue()
        val rows =
            jdbcTemplate.query(
                "select collection_full_battle_id, battle_date, team_idx, player_idx, brawler_idx, stats_kills, " +
                    "stats_mode_stat_type, stats_mode_stat_value, banned_brawler_brawlstars_id, banned_brawler_name " +
                    "from collection_full_battle_team_player order by team_idx, player_idx, brawler_idx",
            ) { rs, _ ->
                tuple(
                    rs.getLong("collection_full_battle_id"),
                    rs.getDate("battle_date").toLocalDate(),
                    rs.getInt("team_idx"),
                    rs.getInt("player_idx"),
                    rs.getInt("brawler_idx"),
                    rs.getObject("stats_kills"),
                    rs.getString("stats_mode_stat_type"),
                    rs.getObject("stats_mode_stat_value"),
                    rs.getObject("banned_brawler_brawlstars_id"),
                    rs.getString("banned_brawler_name"),
                )
            }
        assertThat(rows).containsExactly(
            tuple(header.id, header.battleDate, 0, 0, 0, 1, "duelWins", 0, 16000010L, null),
            tuple(header.id, header.battleDate, 0, 0, 1, null, null, null, null, null),
            tuple(header.id, header.battleDate, 0, 0, 2, null, null, null, null, null),
            tuple(header.id, header.battleDate, 1, 0, 0, 1, "duelWins", 1, 16000010L, null),
            tuple(header.id, header.battleDate, 1, 0, 1, null, null, null, null, null),
            tuple(header.id, header.battleDate, 1, 0, 2, null, null, null, null, null),
        )
    }

    @Test
    fun `넣은 헤더 수를 돌려준다`() {
        // given
        sut.write(listOf(aBattle(battleKey = "existing")))
        val battles =
            listOf(
                aBattle(battleKey = "existing"),
                aBattle(battleKey = "new-1"),
                aBattle(battleKey = "new-2"),
                aBattle(battleKey = "new-1"),
                aBattle(battleKey = "old", battleAt = clock.instant().minus(Duration.ofDays(8))),
            )

        // when
        val actual = sut.write(battles)

        // then
        assertThat(actual).isEqualTo(2)
        assertThat(repository.count()).isEqualTo(3)
    }

    @Test
    fun `팀원 줄을 넣다 실패하면 그 호출의 헤더도 남지 않는다`() {
        // given
        every { teamPlayerRepository.saveAllFullBattleTeamPlayers(any()) } throws
            DataIntegrityViolationException("team player insert failed")

        // when & then
        assertThatThrownBy { sut.write(listOf(aBattle(battleKey = "battle-key"))) }
            .isInstanceOf(DataIntegrityViolationException::class.java)
        assertThat(repository.count()).isZero()
        assertThat(countRows("collection_full_battle_team_player")).isZero()
    }

    @Test
    fun `통계 원본 테이블에는 아무것도 넣지 않는다`() {
        // given
        val statsTables =
            listOf("stats_result_battle", "stats_rank_battle", "stats_result_battle_team_player", "stats_rank_battle_team_player")
        val before = statsTables.associateWith { countRows(it) }

        // when
        sut.write(listOf(aBattle(battleKey = "result-battle"), aBattle(battleKey = "rank-battle", result = null, battleRank = 1)))

        // then
        assertThat(repository.count()).isEqualTo(2)
        assertThat(statsTables.associateWith { countRows(it) }).isEqualTo(before)
    }

    private fun countRows(table: String): Long = jdbcTemplate.queryForObject("select count(*) from $table", Long::class.java)!!

    private fun aBattle(
        battleKey: String,
        battleAt: Instant = recentBattleAt,
        eventModeBrawlStarsId: Long = 2L,
        eventMode: String = "gemGrab",
        eventMap: String? = "Hard Rock Mine",
        mode: String? = "gemGrab",
        type: String? = "ranked",
        result: String? = "victory",
        battleRank: Int? = null,
        hasBrawlerList: Boolean = false,
        playerBrawlStarsTag: String = "#A1",
        teamPlayers: List<CollectionFullBattleTeamPlayer> = threeVsThree(),
    ) = CollectionFullBattle(
        battleKey = battleKey,
        battleAt = battleAt,
        eventBrawlStarsId = 15000001L,
        eventModeBrawlStarsId = eventModeBrawlStarsId,
        eventMode = eventMode,
        eventMap = eventMap,
        mode = mode,
        type = type,
        result = result,
        battleRank = battleRank,
        duration = 120,
        trophyChange = 8,
        starPlayerBrawlStarsTag = "#A1",
        levelBrawlStarsId = null,
        levelName = null,
        hasBrawlerList = hasBrawlerList,
        playerBrawlStarsTag = playerBrawlStarsTag,
        teamPlayers = teamPlayers,
    )

    private fun threeVsThree(brawlerTrophies: Int = 1500): List<CollectionFullBattleTeamPlayer> =
        (0..1).flatMap { teamIdx ->
            (0..2).map { playerIdx ->
                aTeamPlayer(
                    teamIdx = teamIdx,
                    playerIdx = playerIdx,
                    brawlerIdx = 0,
                    brawlerBrawlStarsId = 16000000L + teamIdx * 3 + playerIdx,
                    brawlerTrophies = brawlerTrophies,
                )
            }
        }

    private fun aTeamPlayer(
        teamIdx: Int,
        playerIdx: Int,
        brawlerIdx: Int,
        brawlerBrawlStarsId: Long,
        brawlerTrophies: Int = 1500,
        stats: CollectionFullBattleTeamPlayerStats? = null,
        bannedBrawler: CollectionFullBattleBannedBrawler? = null,
    ) = CollectionFullBattleTeamPlayer(
        teamIdx = teamIdx,
        playerIdx = playerIdx,
        brawlerIdx = brawlerIdx,
        brawlStarsTag = "#T${teamIdx}P$playerIdx",
        name = "플레이어$teamIdx$playerIdx",
        brawlerBrawlStarsId = brawlerBrawlStarsId,
        brawlerName = "브롤러",
        brawlerPower = 11,
        brawlerTrophies = brawlerTrophies,
        brawlerTrophyChange = null,
        stats = stats,
        bannedBrawler = bannedBrawler,
    )

    private fun aStats(
        modeStatType: String? = null,
        modeStatValue: Int? = null,
    ) = CollectionFullBattleTeamPlayerStats(
        kills = 1,
        deaths = 2,
        damageDealt = 3000,
        healing = 400,
        damageTaken = 5000,
        modeStatType = modeStatType,
        modeStatValue = modeStatValue,
    )
}
