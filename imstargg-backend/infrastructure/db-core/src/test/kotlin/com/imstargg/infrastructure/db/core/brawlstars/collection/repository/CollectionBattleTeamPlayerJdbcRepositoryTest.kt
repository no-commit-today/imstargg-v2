package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerBannedBrawlerEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerModeStatEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerStatsEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionFullBattleTeamPlayerRow
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource
import org.springframework.jdbc.core.JdbcTemplate
import java.time.LocalDate

class CollectionBattleTeamPlayerJdbcRepositoryTest(
    private val jdbcTemplate: JdbcTemplate,
) : DbCoreContextTest() {
    private val repository = CollectionBattleTeamPlayerJdbcRepository(jdbcTemplate)
    private val day = LocalDate.of(2026, 11, 18)
    private val nextDay = LocalDate.of(2026, 11, 19)
    private val stats =
        CollectionBattleTeamPlayerStatsEmbeddable(
            kills = 3,
            deaths = 4,
            damageDealt = 5,
            healing = 6,
            damageTaken = 8,
            modeStat = CollectionBattleTeamPlayerModeStatEmbeddable(type = "alphaStat", value = 9),
        )
    private val bannedBrawler = CollectionBattleTeamPlayerBannedBrawlerEmbeddable(brawlStarsId = 16000002L, name = "alphaBanned")

    @Test
    fun `넣은 행을 전투 날짜, 헤더 id, 팀 순번, 팀 안 순번 순으로 읽는다`() {
        val full =
            CollectionBattleTeamPlayerRow(
                battleDate = day,
                battleId = 12L,
                teamIdx = 1,
                playerIdx = 2,
                brawlStarsTag = "#AAA1",
                name = "alpha1",
                brawlerBrawlStarsId = 16000001L,
                brawlerName = "alphaBrawler",
                brawlerPower = 11,
                brawlerTrophies = 701,
                brawlerTrophyChange = -7,
                stats = stats,
                bannedBrawler = bannedBrawler,
            )
        val rows =
            listOf(
                full,
                aRow(battleId = 12L, teamIdx = 1, playerIdx = 0),
                aRow(battleId = 12L, teamIdx = 0, playerIdx = 1),
                aRow(battleId = 11L, teamIdx = 1, playerIdx = 0),
                aRow(battleId = 12L, teamIdx = 0, playerIdx = 0),
                aRow(battleId = 5L, battleDate = nextDay),
            )

        repository.saveAll(CollectionBattleTeamPlayerTable.RESULT, rows.shuffled())
        val found =
            repository.findAll(
                table = CollectionBattleTeamPlayerTable.RESULT,
                battleDates = listOf(nextDay, day),
                fromBattleId = 0L,
                toBattleId = 100L,
            )

        assertThat(found.map { listOf(it.battleDate, it.battleId, it.teamIdx, it.playerIdx) })
            .containsExactly(
                listOf(day, 11L, 1, 0),
                listOf(day, 12L, 0, 0),
                listOf(day, 12L, 0, 1),
                listOf(day, 12L, 1, 0),
                listOf(day, 12L, 1, 2),
                listOf(nextDay, 5L, 0, 0),
            )
        assertThat(found.single { it.playerIdx == 2 }).isEqualTo(full)
    }

    @Test
    fun `전투 날짜와 헤더 id 범위로 거른다`() {
        repository.saveAll(
            CollectionBattleTeamPlayerTable.RANK,
            listOf(
                aRow(battleId = 9L),
                aRow(battleId = 10L),
                aRow(battleId = 15L),
                aRow(battleId = 20L),
                aRow(battleId = 21L),
                aRow(battleId = 15L, battleDate = nextDay),
            ),
        )

        val found =
            repository.findAll(
                table = CollectionBattleTeamPlayerTable.RANK,
                battleDates = listOf(day),
                fromBattleId = 10L,
                toBattleId = 20L,
            )

        assertThat(found.map { it.battleId }).containsExactly(10L, 15L, 20L)
        assertThat(found).allMatch { it.battleDate == day }
    }

    @Test
    fun `순위형과 결과형 테이블은 따로다`() {
        repository.saveAll(CollectionBattleTeamPlayerTable.RANK, listOf(aRow(battleId = 10L)))

        val result =
            repository.findAll(
                table = CollectionBattleTeamPlayerTable.RESULT,
                battleDates = listOf(day),
                fromBattleId = 0L,
                toBattleId = 100L,
            )
        val rank =
            repository.findAll(
                table = CollectionBattleTeamPlayerTable.RANK,
                battleDates = listOf(day),
                fromBattleId = 0L,
                toBattleId = 100L,
            )

        assertThat(result).isEmpty()
        assertThat(rank).hasSize(1)
    }

    @Test
    fun `필수 값만 준 행은 브롤러 이름이 빈 문자열, 트로피 변화가 0 이고 묶음이 null 로 저장된다`() {
        repository.saveAll(
            CollectionBattleTeamPlayerTable.RESULT,
            listOf(
                CollectionBattleTeamPlayerRow(
                    battleDate = day,
                    battleId = 10L,
                    teamIdx = 0,
                    playerIdx = 0,
                    brawlStarsTag = "#AAA1",
                    name = "alpha1",
                    brawlerBrawlStarsId = 16000001L,
                    brawlerPower = 11,
                    brawlerTrophies = 701,
                ),
            ),
        )

        val found =
            repository
                .findAll(
                    table = CollectionBattleTeamPlayerTable.RESULT,
                    battleDates = listOf(day),
                    fromBattleId = 0L,
                    toBattleId = 100L,
                ).single()

        assertThat(found.brawlerName).isEqualTo("")
        assertThat(found.brawlerTrophyChange).isEqualTo(0)
        assertThat(found.stats).isNull()
        assertThat(found.bannedBrawler).isNull()
        val nullColumns =
            jdbcTemplate.queryForObject(
                "select count(*) from stats_result_battle_team_player where stats_kills is null and stats_deaths is null " +
                    "and stats_damage_dealt is null and stats_healing is null and stats_damage_taken is null " +
                    "and stats_mode_stat_type is null and stats_mode_stat_value is null " +
                    "and banned_brawler_brawlstars_id is null and banned_brawler_name is null",
                Int::class.java,
            )
        assertThat(nullColumns).isEqualTo(1)
    }

    @Test
    fun `stats, stats 의 modeStat, 밴의 있음과 없음을 그대로 왕복한다`() {
        val all = aRow(battleId = 10L, playerIdx = 0).copy(stats = stats, bannedBrawler = bannedBrawler)
        val statsOnly = aRow(battleId = 10L, playerIdx = 1).copy(stats = stats.copy(modeStat = null))
        val bannedOnly = aRow(battleId = 10L, playerIdx = 2).copy(bannedBrawler = bannedBrawler)
        val none = aRow(battleId = 10L, playerIdx = 3)
        val statsWithModeStat = aRow(battleId = 10L, playerIdx = 4).copy(stats = stats)
        val rows = listOf(all, statsOnly, bannedOnly, none, statsWithModeStat)

        repository.saveAll(CollectionBattleTeamPlayerTable.RESULT, rows)
        val found =
            repository.findAll(
                table = CollectionBattleTeamPlayerTable.RESULT,
                battleDates = listOf(day),
                fromBattleId = 0L,
                toBattleId = 100L,
            )

        assertThat(found).containsExactlyElementsOf(rows)
        assertThat(found[1].stats!!.modeStat).isNull()
        assertThat(found[1].bannedBrawler).isNull()
        assertThat(found[2].stats).isNull()
    }

    @ParameterizedTest
    @ValueSource(
        strings = [
            "stats_kills = null",
            "stats_damage_taken = null",
            "stats_mode_stat_type = null",
            "stats_mode_stat_value = null",
            "banned_brawler_brawlstars_id = null",
            "banned_brawler_name = null",
            "stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null, stats_damage_taken = null",
        ],
    )
    fun `묶음의 컬럼이 일부만 null 인 행을 읽으면 실패한다`(setNullColumns: String) {
        repository.saveAll(
            CollectionBattleTeamPlayerTable.RESULT,
            listOf(aRow(battleId = 12L, teamIdx = 1, playerIdx = 2).copy(stats = stats, bannedBrawler = bannedBrawler)),
        )
        jdbcTemplate.update("update stats_result_battle_team_player set $setNullColumns")

        assertThatThrownBy {
            repository.findAll(
                table = CollectionBattleTeamPlayerTable.RESULT,
                battleDates = listOf(day),
                fromBattleId = 0L,
                toBattleId = 100L,
            )
        }.isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("table=stats_result_battle_team_player")
            .hasMessageContaining("battleId=12")
            .hasMessageContaining("teamIdx=1")
            .hasMessageContaining("playerIdx=2")
    }

    @Test
    fun `빈 목록을 넣거나 빈 날짜로 읽으면 아무 일도 없다`() {
        repository.saveAll(CollectionBattleTeamPlayerTable.RANK, emptyList())
        repository.saveAll(CollectionBattleTeamPlayerTable.RANK, listOf(aRow(battleId = 10L)))

        val found =
            repository.findAll(
                table = CollectionBattleTeamPlayerTable.RANK,
                battleDates = emptyList(),
                fromBattleId = 0L,
                toBattleId = 100L,
            )

        assertThat(found).isEmpty()
        assertThat(
            repository.findAll(
                table = CollectionBattleTeamPlayerTable.RANK,
                battleDates = listOf(day),
                fromBattleId = 0L,
                toBattleId = 100L,
            ),
        ).hasSize(1)
    }

    @Test
    fun `전체 수집의 팀원 줄을 넣고 순번 0 줄의 태그를 읽는다`() {
        // given
        val duelPlayer =
            (0..2).map { brawlerIdx ->
                aFullBattleRow(battleId = 12L, teamIdx = 0, brawlerIdx = brawlerIdx, brawlStarsTag = "#DUEL1")
            }
        repository.saveAllFullBattleTeamPlayers(
            duelPlayer +
                listOf(
                    aFullBattleRow(battleId = 12L, teamIdx = 1, brawlerIdx = 0, brawlStarsTag = "#DUEL2"),
                    aFullBattleRow(battleId = 9L, brawlerIdx = 0, brawlStarsTag = "#BEFORE"),
                    aFullBattleRow(battleId = 21L, brawlerIdx = 0, brawlStarsTag = "#AFTER"),
                    aFullBattleRow(battleId = 15L, brawlerIdx = 0, brawlStarsTag = "#NEXTDAY", battleDate = nextDay),
                ),
        )

        // when
        val found = repository.findAllFullBattlePlayerTags(battleDates = listOf(day), fromBattleId = 10L, toBattleId = 20L)

        // then
        assertThat(found).containsExactlyInAnyOrder(
            CollectionFullBattlePlayerTag(battleId = 12L, brawlStarsTag = "#DUEL1"),
            CollectionFullBattlePlayerTag(battleId = 12L, brawlStarsTag = "#DUEL2"),
        )
        assertThat(jdbcTemplate.queryForObject("select count(*) from collection_full_battle_team_player", Int::class.java))
            .isEqualTo(7)
    }

    @Test
    fun `전체 수집의 팀원 줄은 없는 값을 NULL 로 넣는다`() {
        // given
        val row = aFullBattleRow(battleId = 10L, brawlerIdx = 0)

        // when
        repository.saveAllFullBattleTeamPlayers(listOf(row))

        // then
        val nullColumns =
            jdbcTemplate.queryForObject(
                "select count(*) from collection_full_battle_team_player where brawler_name is null " +
                    "and brawler_trophy_change is null and stats_kills is null and stats_deaths is null " +
                    "and stats_damage_dealt is null and stats_healing is null and stats_damage_taken is null " +
                    "and stats_mode_stat_type is null and stats_mode_stat_value is null " +
                    "and banned_brawler_brawlstars_id is null and banned_brawler_name is null",
                Int::class.java,
            )
        assertThat(nullColumns).isEqualTo(1)
    }

    @Test
    fun `전체 수집의 팀원 줄은 준 값을 그대로 넣는다`() {
        // given
        val row =
            aFullBattleRow(battleId = 10L, teamIdx = 1, playerIdx = 2, brawlerIdx = 0).copy(
                brawlerName = "alphaBrawler",
                brawlerTrophyChange = 0,
                stats = stats,
                bannedBrawlerBrawlStarsId = 16000002L,
                bannedBrawlerName = null,
            )

        // when
        repository.saveAllFullBattleTeamPlayers(listOf(row))

        // then
        val saved =
            jdbcTemplate
                .queryForMap(
                    "select battle_date, collection_full_battle_id, team_idx, player_idx, brawler_idx, brawlstars_tag, name, " +
                        "brawler_brawlstars_id, brawler_name, brawler_power, brawler_trophies, brawler_trophy_change, " +
                        "stats_kills, stats_deaths, stats_damage_dealt, stats_healing, stats_damage_taken, " +
                        "stats_mode_stat_type, stats_mode_stat_value, banned_brawler_brawlstars_id, banned_brawler_name " +
                        "from collection_full_battle_team_player",
                ).mapKeys { it.key.lowercase() }
        assertThat(saved["battle_date"].toString()).isEqualTo(day.toString())
        assertThat(saved).containsEntry("collection_full_battle_id", 10L)
        assertThat(saved).containsEntry("team_idx", 1)
        assertThat(saved).containsEntry("player_idx", 2)
        assertThat(saved).containsEntry("brawler_idx", 0)
        assertThat(saved).containsEntry("brawlstars_tag", "#AAA1")
        assertThat(saved).containsEntry("name", "alpha1")
        assertThat(saved).containsEntry("brawler_brawlstars_id", 16000001L)
        assertThat(saved).containsEntry("brawler_name", "alphaBrawler")
        assertThat(saved).containsEntry("brawler_power", 11)
        assertThat(saved).containsEntry("brawler_trophies", 701)
        assertThat(saved).containsEntry("brawler_trophy_change", 0)
        assertThat(saved).containsEntry("stats_kills", 3)
        assertThat(saved).containsEntry("stats_deaths", 4)
        assertThat(saved).containsEntry("stats_damage_dealt", 5)
        assertThat(saved).containsEntry("stats_healing", 6)
        assertThat(saved).containsEntry("stats_damage_taken", 8)
        assertThat(saved).containsEntry("stats_mode_stat_type", "alphaStat")
        assertThat(saved).containsEntry("stats_mode_stat_value", 9)
        assertThat(saved).containsEntry("banned_brawler_brawlstars_id", 16000002L)
        assertThat(saved).containsEntry("banned_brawler_name", null)
    }

    @Test
    fun `전체 수집의 빈 목록을 넣거나 빈 날짜로 읽으면 아무 일도 없다`() {
        // given
        repository.saveAllFullBattleTeamPlayers(emptyList())
        repository.saveAllFullBattleTeamPlayers(listOf(aFullBattleRow(battleId = 10L, brawlerIdx = 0)))

        // when
        val found = repository.findAllFullBattlePlayerTags(battleDates = emptyList(), fromBattleId = 0L, toBattleId = 100L)

        // then
        assertThat(found).isEmpty()
        assertThat(repository.findAllFullBattlePlayerTags(battleDates = listOf(day), fromBattleId = 0L, toBattleId = 100L)).hasSize(1)
    }

    private fun aFullBattleRow(
        battleId: Long,
        teamIdx: Int = 0,
        playerIdx: Int = 0,
        brawlerIdx: Int,
        brawlStarsTag: String = "#AAA1",
        battleDate: LocalDate = day,
    ) = CollectionFullBattleTeamPlayerRow(
        battleDate = battleDate,
        battleId = battleId,
        teamIdx = teamIdx,
        playerIdx = playerIdx,
        brawlerIdx = brawlerIdx,
        brawlStarsTag = brawlStarsTag,
        name = "alpha1",
        brawlerBrawlStarsId = 16000001L + brawlerIdx,
        brawlerName = null,
        brawlerPower = 11,
        brawlerTrophies = 701,
        brawlerTrophyChange = null,
    )

    private fun aRow(
        battleId: Long,
        teamIdx: Int = 0,
        playerIdx: Int = 0,
        battleDate: LocalDate = day,
    ) = CollectionBattleTeamPlayerRow(
        battleDate = battleDate,
        battleId = battleId,
        teamIdx = teamIdx,
        playerIdx = playerIdx,
        brawlStarsTag = "#AAA1",
        name = "alpha1",
        brawlerBrawlStarsId = 16000001L,
        brawlerPower = 11,
        brawlerTrophies = 701,
    )
}
