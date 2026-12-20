package com.imstargg.batch.statistics.implement

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.domain.StatsBattleHeader
import com.imstargg.batch.statistics.domain.StatsBattleTeamPlayer
import com.imstargg.batch.statistics.domain.StatsBattleTeamPlayerBannedBrawler
import com.imstargg.batch.statistics.domain.StatsBattleTeamPlayerBrawler
import com.imstargg.batch.statistics.domain.StatsBattleTeamPlayerModeStat
import com.imstargg.batch.statistics.domain.StatsBattleTeamPlayerStats
import com.imstargg.batch.statistics.domain.StatsResultBattle
import com.imstargg.core.enums.BattleResult
import com.imstargg.core.enums.BattleType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayer
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayerBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerBannedBrawlerEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerModeStatEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerStatsEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import io.mockk.every
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.test.util.ReflectionTestUtils
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime

class StatsBattleAssemblerTest(
    private val assembler: StatsBattleAssembler,
    private val teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository,
    private val resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    private val rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val date = LocalDate.of(2026, 11, 5)

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `팀원 행으로 저장된 결과 전투를 조립한다`() {
        val header = saveResult(key = "k1", teams = null)
        val rows =
            rowsOf(
                battleId = header.id!!,
                battleDate = date,
                tags = listOf(listOf("#AAA1", "#AAA2", "#AAA3"), listOf("#BBB1", "#BBB2", "#BBB3")),
            )
        val stats =
            CollectionBattleTeamPlayerStatsEmbeddable(
                kills = 3,
                deaths = 1,
                damageDealt = 2500,
                healing = 0,
                damageTaken = 1800,
                modeStat = CollectionBattleTeamPlayerModeStatEmbeddable("goals", 1),
            )
        val bannedBrawler = CollectionBattleTeamPlayerBannedBrawlerEmbeddable(16000022, "TICK")
        val saved =
            rows.toMutableList().also {
                it[4] = rows[4].copy(stats = stats, bannedBrawler = bannedBrawler, brawlerTrophyChange = 5)
                it[2] = rows[2].copy(stats = stats.copy(modeStat = null))
                it[3] = rows[3].copy(bannedBrawler = bannedBrawler)
            }
        teamPlayerRepository.saveAll(CollectionBattleTeamPlayerTable.RESULT, listOf(5, 2, 0, 4, 1, 3).map { saved[it] })

        val battle = assembler.assembleResult(listOf(header)).single()

        assertThat(battle.teams.map { it.size }).containsExactly(3, 3)
        assertThat(battle.teams.flatten().map { it.brawlStarsTag })
            .containsExactly("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val player = battle.teams[1][1]
        assertThat(
            player.stats,
        ).isEqualTo(
            StatsBattleTeamPlayerStats(
                kills = 3,
                deaths = 1,
                damageDealt = 2500,
                healing = 0,
                damageTaken = 1800,
                modeStat = StatsBattleTeamPlayerModeStat("goals", 1),
            ),
        )
        assertThat(player.bannedBrawler).isEqualTo(StatsBattleTeamPlayerBannedBrawler(16000022L, "TICK"))
        assertThat(player.brawler.trophyChange).isEqualTo(5)
        assertThat(
            battle.teams[0][2].stats,
        ).isEqualTo(StatsBattleTeamPlayerStats(kills = 3, deaths = 1, damageDealt = 2500, healing = 0, damageTaken = 1800))
        assertThat(battle.teams[0][2].bannedBrawler).isNull()
        assertThat(battle.teams[1][0].stats).isNull()
        assertThat(battle.teams[1][0].bannedBrawler).isEqualTo(StatsBattleTeamPlayerBannedBrawler(16000022L, "TICK"))
        assertThat(battle.teams[0][0].stats).isNull()
        assertThat(battle.teams[0][0].bannedBrawler).isNull()
        assertThat(battle.id).isEqualTo(header.id)
        assertThat(battle.battleDate).isEqualTo(date)
        assertThat(battle.eventMode).isEqualTo("gemGrab")
        assertThat(battle.trophyChange).isEqualTo(8)
        assertThat(battle.duration).isEqualTo(120)
        assertThat(battle.result).isEqualTo(BattleResult.VICTORY.code)
        assertThat(battle.starPlayerBrawlStarsTag).isEqualTo("#AAA1")
    }

    @Test
    fun `문서로 저장된 전투는 문서에서 만들고 stats 와 밴은 null 이다`() {
        val header = saveResult(key = "k1", teams = documentOf(listOf(listOf("#AAA1", "#AAA2"), listOf("#BBB1", "#BBB2"))))

        val battle = assembler.assembleResult(listOf(header)).single()

        assertThat(battle.teams).containsExactly(
            listOf(expectedPlayer("#AAA1", 1), expectedPlayer("#AAA2", 2)),
            listOf(expectedPlayer("#BBB1", 3), expectedPlayer("#BBB2", 4)),
        )
        assertThat(battle.teams.flatten()).allSatisfy {
            assertThat(it.stats).isNull()
            assertThat(it.bannedBrawler).isNull()
            assertThat(it.brawler.trophyChange).isZero()
        }
        assertThat(battle.eventMode).isEqualTo("gemGrab")
        assertThat(battle.trophyChange).isEqualTo(8)
        assertThat(battle.duration).isEqualTo(120)
    }

    @Test
    fun `같은 전투는 문서로 저장하든 팀원 행으로 저장하든 같은 팀 목록이 된다`() {
        val tags = listOf(listOf("#AAA1", "#AAA2", "#AAA3"), listOf("#BBB1", "#BBB2", "#BBB3"))
        val document = saveResult(key = "k1", teams = documentOf(tags))
        val rowHeader = saveResult(key = "k2", teams = null)
        teamPlayerRepository.saveAll(
            CollectionBattleTeamPlayerTable.RESULT,
            rowsOf(battleId = rowHeader.id!!, battleDate = date, tags = tags),
        )

        val battles = assembler.assembleResult(listOf(document, rowHeader))

        assertThat(battles[0].teams).isEqualTo(battles[1].teams)
        assertThat(battles[1].teams.flatten()).allSatisfy {
            assertThat(it.stats).isNull()
            assertThat(it.bannedBrawler).isNull()
        }
    }

    @Test
    fun `문서 행과 팀원 행이 섞여도 입력 순서대로 돌려준다`() {
        val laterDate = LocalDate.of(2026, 11, 6)
        val earlierDate = LocalDate.of(2026, 11, 4)
        val doc1 = saveResult(key = "k1", teams = documentOf(listOf(listOf("#DDD1"), listOf("#DDD2"))))
        val rows1 = saveResult(key = "k2", teams = null, battleDate = laterDate)
        val doc2 = saveResult(key = "k3", teams = documentOf(listOf(listOf("#EEE1"), listOf("#EEE2"))))
        val rows2 = saveResult(key = "k4", teams = null, battleDate = earlierDate)
        teamPlayerRepository.saveAll(
            CollectionBattleTeamPlayerTable.RESULT,
            rowsOf(battleId = rows1.id!!, battleDate = laterDate, tags = listOf(listOf("#AAA1", "#AAA2"), listOf("#BBB1", "#BBB2"))) +
                rowsOf(battleId = rows2.id!!, battleDate = earlierDate, tags = listOf(listOf("#CCC1"), listOf("#CCC2"), listOf("#CCC3"))),
        )
        val repository = delegatingRepository()
        val input = listOf(doc1, rows1, doc2, rows2)

        val battles = StatsBattleAssembler(repository).assembleResult(input)

        assertThat(battles.map { it.id }).containsExactlyElementsOf(input.map { it.id })
        assertThat(battles.map { b -> b.teams.map { team -> team.map { it.brawlStarsTag } } }).containsExactly(
            listOf(listOf("#DDD1"), listOf("#DDD2")),
            listOf(listOf("#AAA1", "#AAA2"), listOf("#BBB1", "#BBB2")),
            listOf(listOf("#EEE1"), listOf("#EEE2")),
            listOf(listOf("#CCC1"), listOf("#CCC2"), listOf("#CCC3")),
        )
        val dates = slot<Collection<LocalDate>>()
        verify(exactly = 1) {
            repository.findAll(
                table = CollectionBattleTeamPlayerTable.RESULT,
                battleDates = capture(dates),
                fromBattleId = rows1.id!!,
                toBattleId = rows2.id!!,
            )
        }
        assertThat(dates.captured).containsExactlyInAnyOrder(laterDate, earlierDate)
    }

    @Test
    fun `teams 가 없는데 팀원 행도 없으면 실패한다`() {
        val header = saveResult(key = "k1", teams = null)

        assertThatThrownBy { assembler.assembleResult(listOf(header)) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("stats_result_battle_team_player")
            .hasMessageContaining("${header.id}")
    }

    @Test
    fun `한 전투의 팀원 행이 이어서 오지 않으면 실패한다`() {
        val first = resultHeader(key = "k1", teams = null)
        ReflectionTestUtils.setField(first, "id", 1L)
        val second = resultHeader(key = "k2", teams = null)
        ReflectionTestUtils.setField(second, "id", 2L)
        val tags = listOf(listOf("#AAA1", "#AAA2"), listOf("#BBB1", "#BBB2"))
        val firstRows = rowsOf(battleId = 1L, battleDate = date, tags = tags)
        val secondRows = rowsOf(battleId = 2L, battleDate = date, tags = tags)
        val repository = mockk<CollectionBattleTeamPlayerJdbcRepository>()
        every { repository.findAll(table = any(), battleDates = any(), fromBattleId = any(), toBattleId = any()) } returns
            listOf(firstRows[0]) + secondRows + firstRows.drop(1)

        assertThatThrownBy { StatsBattleAssembler(repository).assembleResult(listOf(first, second)) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("stats_result_battle_team_player")
            .hasMessageContaining("battleId=1")
    }

    @Test
    fun `문서 행만 있으면 팀원 테이블을 조회하지 않는다`() {
        val repository = mockk<CollectionBattleTeamPlayerJdbcRepository>()
        val mockAssembler = StatsBattleAssembler(repository)
        val result = resultHeader(key = "k1", teams = documentOf(listOf(listOf("#AAA1"), listOf("#BBB1"))))
        ReflectionTestUtils.setField(result, "id", 1L)
        val rank = rankHeader(key = "k1", teams = documentOf(listOf(listOf("#AAA1"), listOf("#BBB1"))))
        ReflectionTestUtils.setField(rank, "id", 1L)

        val results = mockAssembler.assembleResult(listOf(result))
        val ranks = mockAssembler.assembleRank(listOf(rank))
        val empty = mockAssembler.assembleResult(emptyList())

        assertThat(
            results
                .single()
                .teams
                .flatten()
                .map { it.brawlStarsTag },
        ).containsExactly("#AAA1", "#BBB1")
        assertThat(
            ranks
                .single()
                .teams
                .flatten()
                .map { it.brawlStarsTag },
        ).containsExactly("#AAA1", "#BBB1")
        assertThat(empty).isEmpty()
        verify(exactly = 0) { repository.findAll(table = any(), battleDates = any(), fromBattleId = any(), toBattleId = any()) }
    }

    @Test
    fun `문서가 있는 헤더는 팀원 행이 함께 있어도 문서에서 만든다`() {
        val tags = listOf(listOf("#AAA1", "#AAA2"), listOf("#BBB1", "#BBB2"))
        val before = saveResult(key = "k1", teams = null)
        val restored = saveResult(key = "k2", teams = documentOf(tags))
        val after = saveResult(key = "k3", teams = null)
        teamPlayerRepository.saveAll(
            CollectionBattleTeamPlayerTable.RESULT,
            rowsOf(battleId = before.id!!, battleDate = date, tags = tags) +
                rowsOf(battleId = restored.id!!, battleDate = date, tags = tags).map {
                    it.copy(
                        stats =
                            CollectionBattleTeamPlayerStatsEmbeddable(
                                kills = 9,
                                deaths = 0,
                                damageDealt = 0,
                                healing = 0,
                                damageTaken = 0,
                            ),
                        brawlerTrophyChange = 7,
                    )
                } +
                rowsOf(battleId = after.id!!, battleDate = date, tags = tags),
        )

        val battles = assembler.assembleResult(listOf(before, restored, after))

        assertThat(battles.map { it.id }).containsExactly(before.id, restored.id, after.id)
        assertThat(battles[1].teams.flatten()).hasSize(4).allSatisfy {
            assertThat(it.stats).isNull()
            assertThat(it.brawler.trophyChange).isZero()
        }
        assertThat(battles[0].teams.flatten()).hasSize(4)
        assertThat(battles[2].teams.flatten()).hasSize(4)
    }

    @Test
    fun `순위 전투도 같은 규칙으로 조립한다`() {
        val tags = (1..4).map { team -> (1..3).map { player -> "#R${team}P$player" } }
        val header = rankBattleJpaRepository.saveAndFlush(rankHeader(key = "k1", teams = null, playerTag = "#R3P1"))
        teamPlayerRepository.saveAll(
            CollectionBattleTeamPlayerTable.RANK,
            rowsOf(battleId = header.id!!, battleDate = date, tags = tags).reversed(),
        )
        val document =
            rankBattleJpaRepository.saveAndFlush(rankHeader(key = "k2", teams = documentOf(tags), playerTag = "#R3P1"))

        val battles = assembler.assembleRank(listOf(header, document))

        val battle = battles[0]
        assertThat(battle.teams.map { it.size }).containsExactly(3, 3, 3, 3)
        assertThat(battle.teams.map { team -> team.map { it.brawlStarsTag } }).isEqualTo(tags)
        assertThat(battle.battleRank).isEqualTo(2)
        assertThat(battle.eventMode).isEqualTo("trioShowdown")
        assertThat(battle.trophyChange).isEqualTo(8)
        assertThat(battle.playerTeams().single().map { it.brawlStarsTag }).containsExactly("#R3P1", "#R3P2", "#R3P3")
        assertThat(battles[1].teams).isEqualTo(battle.teams)
    }

    @Test
    fun `playerTeams 와 enemyTeams 는 수집한 플레이어의 태그로 가른다`() {
        val team1 = listOf(expectedPlayer("#AAA1", 1), expectedPlayer("#AAA2", 2))
        val team2 = listOf(expectedPlayer("#BBB1", 3), expectedPlayer("#BBB2", 4))
        val team3 = listOf(expectedPlayer("#CCC1", 5), expectedPlayer("#CCC2", 6))
        val battle =
            StatsResultBattle(
                header =
                    StatsBattleHeader(
                        id = 1L,
                        battleKey = "k1",
                        battleAt = noonOf(date),
                        battleDate = date,
                        eventBrawlStarsId = 1L,
                        eventModeBrawlStarsId = 0L,
                        eventMap = "test-map",
                        eventMode = "gemGrab",
                        mode = "gemGrab",
                        type = BattleType.RANKED.code,
                        playerBrawlStarsTag = "#BBB2",
                        trophyChange = 0,
                    ),
                teams = listOf(team1, team2, team3),
                result = BattleResult.VICTORY.code,
                starPlayerBrawlStarsTag = null,
                duration = 0,
            )

        assertThat(battle.playerTeams()).containsExactly(team2)
        assertThat(battle.enemyTeams()).containsExactly(team1, team3)
    }

    private fun delegatingRepository(): CollectionBattleTeamPlayerJdbcRepository {
        val repository = mockk<CollectionBattleTeamPlayerJdbcRepository>()
        every { repository.findAll(table = any(), battleDates = any(), fromBattleId = any(), toBattleId = any()) } answers {
            teamPlayerRepository.findAll(table = firstArg(), battleDates = secondArg(), fromBattleId = thirdArg(), toBattleId = arg(3))
        }
        return repository
    }

    private fun saveResult(
        key: String,
        teams: List<List<CollectionBattleEntityTeamPlayer>>?,
        battleDate: LocalDate = date,
    ): CollectionResultBattleEntity =
        resultBattleJpaRepository.saveAndFlush(resultHeader(key = key, teams = teams, battleDate = battleDate))

    private fun resultHeader(
        key: String,
        teams: List<List<CollectionBattleEntityTeamPlayer>>?,
        battleDate: LocalDate = date,
    ): CollectionResultBattleEntity =
        CollectionResultBattleEntity(
            battleKey = key,
            battleAt = noonOf(battleDate),
            eventBrawlStarsId = 1L,
            eventModeBrawlStarsId = 0L,
            eventMap = "test-map",
            mode = "gemGrab",
            type = BattleType.RANKED.code,
            playerBrawlStarsTag = teams?.first()?.first()?.brawlStarsTag ?: "#AAA1",
            teams = teams,
            starPlayerBrawlStarsTag = "#AAA1",
            result = BattleResult.VICTORY.code,
            eventMode = "gemGrab",
            trophyChange = 8,
            duration = 120,
        )

    private fun rankHeader(
        key: String,
        teams: List<List<CollectionBattleEntityTeamPlayer>>?,
        playerTag: String = "#AAA1",
    ): CollectionRankBattleEntity =
        CollectionRankBattleEntity(
            battleKey = key,
            battleAt = noonOf(date),
            eventBrawlStarsId = 1L,
            eventModeBrawlStarsId = 0L,
            eventMap = "test-map",
            mode = "trioShowdown",
            type = BattleType.RANKED.code,
            playerBrawlStarsTag = playerTag,
            teams = teams,
            battleRank = 2,
            eventMode = "trioShowdown",
            trophyChange = 8,
        )

    private fun documentOf(tags: List<List<String>>): List<List<CollectionBattleEntityTeamPlayer>> {
        var brawlerId = 0L
        return tags.map { team ->
            team.map { tag ->
                brawlerId++
                CollectionBattleEntityTeamPlayer(
                    brawlStarsTag = tag,
                    name = nameOf(tag),
                    brawler =
                        CollectionBattleEntityTeamPlayerBrawler(
                            brawlStarsId = brawlerId,
                            name = "brawler$brawlerId",
                            power = 11,
                            trophies = 1000,
                        ),
                )
            }
        }
    }

    private fun rowsOf(
        battleId: Long,
        battleDate: LocalDate,
        tags: List<List<String>>,
    ): List<CollectionBattleTeamPlayerRow> {
        var brawlerId = 0L
        return tags.flatMapIndexed { teamIdx, team ->
            team.mapIndexed { playerIdx, tag ->
                brawlerId++
                CollectionBattleTeamPlayerRow(
                    battleDate = battleDate,
                    battleId = battleId,
                    teamIdx = teamIdx,
                    playerIdx = playerIdx,
                    brawlStarsTag = tag,
                    name = nameOf(tag),
                    brawlerBrawlStarsId = brawlerId,
                    brawlerName = "brawler$brawlerId",
                    brawlerPower = 11,
                    brawlerTrophies = 1000,
                )
            }
        }
    }

    private fun expectedPlayer(
        tag: String,
        brawlerId: Long,
    ): StatsBattleTeamPlayer =
        StatsBattleTeamPlayer(
            brawlStarsTag = tag,
            name = nameOf(tag),
            brawler = StatsBattleTeamPlayerBrawler(brawlStarsId = brawlerId, name = "brawler$brawlerId", power = 11, trophies = 1000),
        )

    private fun nameOf(tag: String): String = "alpha" + tag.removePrefix("#")

    private fun noonOf(date: LocalDate): Instant = OffsetDateTime.parse("${date}T12:00:00+09:00").toInstant()
}
