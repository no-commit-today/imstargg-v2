package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.CoreWorkerContextTest
import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.core.enums.RankedRank
import com.imstargg.infrastructure.db.core.brawlstars.collection.BattleKeyEmbedded
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerBannedBrawlerEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerModeStatEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerStatsEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionEventModeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.support.datetime.KOREA_ZONE
import com.imstargg.support.datetime.toKoreaLocalDate
import com.imstargg.worker.brawlstars.domain.Battle
import com.imstargg.worker.brawlstars.domain.BattleEvent
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayer
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayerBannedBrawler
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayerBrawler
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayerModeStat
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayerStats
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleFilterCounts
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleFilterCounts.Filtered
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleFilterReason
import com.ninjasquad.springmockk.MockkSpyBean
import io.mockk.every
import io.mockk.verify
import io.mockk.verifyOrder
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Nested
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Clock
import java.time.Duration
import java.time.Instant

class CollectionBattleAggregateApplierTest(
    private val sut: CollectionBattleAggregateApplier,
    private val cleanUp: CleanUp,
    private val collectionRankBattleRepository: CollectionRankBattleJpaRepository,
    private val collectionResultBattleRepository: CollectionResultBattleJpaRepository,
    private val clock: Clock,
    private val collectionEventModeRepository: CollectionEventModeJpaRepository,
    private val collectionEventModeSnapshot: CollectionEventModeSnapshot,
    private val jdbcTemplate: JdbcTemplate,
) : CoreWorkerContextTest() {
    @MockkSpyBean
    private lateinit var teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository

    @BeforeEach
    fun setUp() {
        collectionEventModeRepository.saveAll(
            listOf(0L, 2L, 3L, 5L, 17L, 20L, 22L, 45L, 48L).map { CollectionEventModeEntity(it, CollectionEventModeType.RESULT_3VS3) } +
                CollectionEventModeEntity(6L, CollectionEventModeType.SOLO_SHOWDOWN) +
                CollectionEventModeEntity(9L, CollectionEventModeType.DUO_SHOWDOWN) +
                CollectionEventModeEntity(38L, CollectionEventModeType.TRIO_SHOWDOWN),
        )
        collectionEventModeSnapshot.reload()
    }

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Nested
    inner class `apply 중복 수집` {
        @Test
        fun `rank 배틀을 같은 팀 A B C 가 동시에 수집해 넘겨도 1 row 만 저장된다`() {
            // given
            val battleAt = clock.instant().minus(Duration.ofHours(1))
            val battleKey = "rank-battle-key"
            val battles =
                listOf(
                    createRankBattle(battleKey = battleKey, battleAt = battleAt, playerBrawlStarsTag = "#A"),
                    createRankBattle(battleKey = battleKey, battleAt = battleAt, playerBrawlStarsTag = "#B"),
                    createRankBattle(battleKey = battleKey, battleAt = battleAt, playerBrawlStarsTag = "#C"),
                )

            // when
            sut.apply(battles)

            // then
            val saved = collectionRankBattleRepository.findAll()
            assertThat(saved)
                .singleElement()
                .extracting { it.playerBrawlStarsTag }
                .isEqualTo("#A")
        }

        @Test
        fun `result 배틀도 같은 battle_key 인 중복 수집은 1 row 만 저장된다`() {
            // given
            val battleAt = clock.instant().minus(Duration.ofHours(1))
            val battleKey = "result-battle-key"
            val battles =
                listOf(
                    createResultBattle(battleKey = battleKey, battleAt = battleAt, playerBrawlStarsTag = "#A"),
                    createResultBattle(battleKey = battleKey, battleAt = battleAt, playerBrawlStarsTag = "#B"),
                )

            // when
            sut.apply(battles)

            // then
            assertThat(collectionResultBattleRepository.count()).isEqualTo(1)
        }
    }

    @Nested
    inner class `apply 브롤러 이름` {
        @Test
        fun `브롤러 이름이 null 이면 팀원 행에 빈 문자열로 저장한다`() {
            // given
            val battleAt = clock.instant().minus(Duration.ofHours(1))
            val teams =
                createTeam3v3().map { team ->
                    team.map { player ->
                        if (player.brawlStarsTag == "#A1") {
                            BattleTeamPlayer(
                                brawlStarsTag = player.brawlStarsTag,
                                name = player.name,
                                brawler =
                                    BattleTeamPlayerBrawler(
                                        brawlStarsId = player.brawler.brawlStarsId,
                                        name = null,
                                        power = player.brawler.power,
                                        trophies = player.brawler.trophies,
                                        trophyChange = player.brawler.trophyChange,
                                    ),
                            )
                        } else {
                            player
                        }
                    }
                }
            val battle =
                createResultBattle(
                    battleKey = "hidden-brawler-battle-key",
                    battleAt = battleAt,
                    playerBrawlStarsTag = "#A1",
                    teams = teams,
                )

            // when
            sut.apply(listOf(battle))

            // then
            val brawlerNames =
                findTeamPlayerRows(CollectionBattleTeamPlayerTable.RESULT, battleAt)
                    .associate { it.brawlStarsTag to it.brawlerName }
            assertThat(brawlerNames["#A1"]).isEqualTo("")
            assertThat(brawlerNames["#A2"]).isEqualTo("brawler2")
        }
    }

    @Nested
    inner class `apply 수집 모드` {
        @Test
        fun `허용 목록 밖 모드의 결과형 전투는 저장하지 않는다`() {
            // given
            val battle =
                createResultBattle(
                    battleKey = "wipeout-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#A1",
                    modeBrawlStarsId = 25L,
                    mode = "wipeout",
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionResultBattleRepository.count()).isZero()
        }

        @Test
        fun `듀얼은 2x3 으로 펼쳐져도 저장하지 않는다`() {
            // given
            val battle =
                createResultBattle(
                    battleKey = "duel-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#DUEL0",
                    teams = createDuelTeams(),
                    modeBrawlStarsId = 24L,
                    mode = "duels",
                    brawlersExpanded = true,
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionResultBattleRepository.count()).isZero()
        }

        @Test
        fun `듀얼에 3대3 결과형 유형을 매겨도 펼친 전투는 저장하지 않는다`() {
            // given
            collectionEventModeRepository.save(CollectionEventModeEntity(24L, CollectionEventModeType.RESULT_3VS3))
            collectionEventModeSnapshot.reload()

            // when
            sut.apply(
                listOf(
                    createResultBattle(
                        battleKey = "duel-battle-key",
                        battleAt = recentBattleAt(),
                        playerBrawlStarsTag = "#DUEL0",
                        teams = createDuelTeams(),
                        modeBrawlStarsId = 24L,
                        mode = "duels",
                        brawlersExpanded = true,
                    ),
                    createResultBattle(battleKey = "k20", battleAt = recentBattleAt(), playerBrawlStarsTag = "#A", modeBrawlStarsId = 20L),
                ),
            )

            // then
            assertThat(collectionResultBattleRepository.findAll().map { it.eventModeBrawlStarsId })
                .isEqualTo(listOf(20L))
        }

        @Test
        fun `mode 문자열이 아니라 modeId 로 판정한다`() {
            // given
            val battleAt = recentBattleAt()
            val battles =
                listOf(
                    createResultBattle(
                        battleKey = "hockey-battle-key",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#A1",
                        modeBrawlStarsId = 45L,
                        mode = "brawlBall",
                    ),
                    createResultBattle(
                        battleKey = "wipeout-battle-key",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#A1",
                        modeBrawlStarsId = 25L,
                        mode = "gemGrab",
                    ),
                )

            // when
            sut.apply(battles)

            // then
            assertThat(collectionResultBattleRepository.findAll().map { it.eventModeBrawlStarsId })
                .containsExactly(45L)
        }

        @Test
        fun `핵심 모드라도 팀 구성이 다르면 저장하지 않는다`() {
            // given
            val battle =
                createResultBattle(
                    battleKey = "2x2-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#T0P0",
                    teams = createTeams(teamCount = 2, teamSize = 2),
                    modeBrawlStarsId = 20L,
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionResultBattleRepository.count()).isZero()
        }

        @Test
        fun `팀 수가 다르면 팀당 인원이 맞아도 저장하지 않는다 - 솔로 쇼다운 9팀`() {
            // given
            val battle =
                createRankBattle(
                    battleKey = "solo-9-teams-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#T0P0",
                    modeBrawlStarsId = 6L,
                    teams = createTeams(teamCount = 9, teamSize = 1),
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionRankBattleRepository.count()).isZero()
        }

        @Test
        fun `팀 수가 다르면 팀당 인원이 맞아도 저장하지 않는다 - 넉아웃 3팀`() {
            // given
            val battle =
                createResultBattle(
                    battleKey = "knockout-3-teams-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#T0P0",
                    teams = createTeams(teamCount = 3, teamSize = 3),
                    modeBrawlStarsId = 20L,
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionResultBattleRepository.count()).isZero()
        }

        @Test
        fun `아레나는 battlelog 가 siege 로 보내도 modeId 48 이면 결과형으로 저장된다`() {
            // given
            val battle =
                createResultBattle(
                    battleKey = "arena-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#A1",
                    modeBrawlStarsId = 48L,
                    mode = "siege",
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionResultBattleRepository.findAll().map { it.eventModeBrawlStarsId })
                .containsExactly(48L)
        }

        @Test
        fun `결과형 모드의 순위 전투는 순위형으로 저장하지 않는다`() {
            // given
            val battle =
                createRankBattle(
                    battleKey = "knockout-rank-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#T0P0",
                    modeBrawlStarsId = 20L,
                    teams = createTeams(teamCount = 2, teamSize = 3),
                    battleRank = 1,
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionRankBattleRepository.count()).isZero()
        }

        @Test
        fun `쇼다운의 결과 전투는 결과형으로 저장하지 않는다`() {
            // given
            val battle =
                createRankBattle(
                    battleKey = "showdown-result-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#SOLO1",
                    modeBrawlStarsId = 6L,
                    battleRank = null,
                    result = "victory",
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionResultBattleRepository.count()).isZero()
        }

        @Test
        fun `솔로·듀오·트리오 쇼다운은 순위형으로 저장된다`() {
            // given
            val battleAt = recentBattleAt()
            val battles =
                listOf(
                    createRankBattle(
                        battleKey = "solo-battle-key",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#T0P0",
                        modeBrawlStarsId = 6L,
                        teams = createTeams(teamCount = 10, teamSize = 1),
                    ),
                    createRankBattle(
                        battleKey = "duo-battle-key",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#T0P0",
                        modeBrawlStarsId = 9L,
                        teams = createTeams(teamCount = 5, teamSize = 2),
                    ),
                    createRankBattle(
                        battleKey = "trio-battle-key",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#T0P0",
                        modeBrawlStarsId = 38L,
                        teams = createTeams(teamCount = 4, teamSize = 3),
                    ),
                )

            // when
            sut.apply(battles)

            // then
            assertThat(collectionRankBattleRepository.findAll().map { it.eventModeBrawlStarsId })
                .containsExactlyInAnyOrder(6L, 9L, 38L)
        }

        @Test
        fun `트로피전 솔로 쇼다운도 순위형으로 저장된다`() {
            // given
            // 운영의 실제 쇼다운 경로는 경쟁전(soloRanked)이 아니라 트로피전(ranked)이다 — MIN_TROPHY 분기를 거친다
            val battle =
                createRankBattle(
                    battleKey = "trophy-solo-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#SOLO1",
                    modeBrawlStarsId = 6L,
                    type = "ranked",
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionRankBattleRepository.findAll().map { it.eventModeBrawlStarsId })
                .containsExactly(6L)
        }
    }

    @Nested
    inner class `apply 수집 모드 목록` {
        @Test
        fun `목록에서 지운 모드는 다시 읽은 뒤부터 저장하지 않는다`() {
            // given
            collectionEventModeRepository.delete(collectionEventModeRepository.findByEventModeBrawlStarsId(20L)!!)
            collectionEventModeSnapshot.reload()

            // when
            sut.apply(
                listOf(
                    createResultBattle(battleKey = "k20", battleAt = recentBattleAt(), playerBrawlStarsTag = "#A", modeBrawlStarsId = 20L),
                ),
            )

            // then
            assertThat(collectionResultBattleRepository.count()).isEqualTo(0)
        }

        @Test
        fun `목록에 더한 모드는 다시 읽은 뒤부터 저장한다`() {
            // given
            collectionEventModeRepository.save(CollectionEventModeEntity(25L, CollectionEventModeType.RESULT_3VS3))
            collectionEventModeSnapshot.reload()

            // when
            sut.apply(
                listOf(
                    createResultBattle(battleKey = "k25", battleAt = recentBattleAt(), playerBrawlStarsTag = "#A", modeBrawlStarsId = 25L),
                ),
            )

            // then
            assertThat(collectionResultBattleRepository.count()).isEqualTo(1)
        }

        @Test
        fun `다시 읽기 전에는 이전 목록으로 판정한다`() {
            // given
            collectionEventModeRepository.save(CollectionEventModeEntity(25L, CollectionEventModeType.RESULT_3VS3))

            // when
            sut.apply(
                listOf(
                    createResultBattle(battleKey = "k25", battleAt = recentBattleAt(), playerBrawlStarsTag = "#A", modeBrawlStarsId = 25L),
                ),
            )

            // then
            assertThat(collectionResultBattleRepository.count()).isEqualTo(0)
        }

        @Test
        fun `유형 구성과 다른 모드에 유형을 매기면 그 모드의 전투만 저장하지 않는다`() {
            // given
            collectionEventModeRepository.save(CollectionEventModeEntity(31L, CollectionEventModeType.RESULT_3VS3))
            collectionEventModeSnapshot.reload()

            // when
            sut.apply(
                listOf(
                    createResultBattle(
                        battleKey = "k31",
                        battleAt = recentBattleAt(),
                        playerBrawlStarsTag = "#T0P0",
                        teams = createTeams(2, 5),
                        modeBrawlStarsId = 31L,
                    ),
                    createResultBattle(battleKey = "k20", battleAt = recentBattleAt(), playerBrawlStarsTag = "#A", modeBrawlStarsId = 20L),
                ),
            )

            // then
            assertThat(collectionResultBattleRepository.findAll().map { it.eventModeBrawlStarsId })
                .isEqualTo(listOf(20L))
        }
    }

    @Nested
    inner class `apply 헤더와 팀원 행` {
        @Test
        fun `결과 전투의 헤더는 teams 없이 새 값을 가진다`() {
            val battle =
                createResultBattle(
                    battleKey = "result-header-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#A1",
                    mode = "knockout",
                    trophyChange = -5,
                    duration = 95,
                )

            sut.apply(listOf(battle))

            val header = collectionResultBattleRepository.findAll().single()
            assertThat(header.teams).isNull()
            assertThat(header.eventMode).isEqualTo("knockout")
            assertThat(header.trophyChange).isEqualTo(-5)
            assertThat(header.duration).isEqualTo(95)
        }

        @Test
        fun `결과 전투의 팀원 행을 슬롯마다 한 줄씩 넣는다`() {
            val battleAt = recentBattleAt()
            val teams = createTeam3v3WithStats()
            val battle =
                createResultBattle(
                    battleKey = "result-rows-battle-key",
                    battleAt = battleAt,
                    playerBrawlStarsTag = "#A1",
                    teams = teams,
                )

            sut.apply(listOf(battle))

            val header = collectionResultBattleRepository.findAll().single()
            val expected =
                teams.flatMapIndexed { teamIdx, team ->
                    team.mapIndexed { playerIdx, player ->
                        CollectionBattleTeamPlayerRow(
                            battleDate = battleAt.toKoreaLocalDate(),
                            battleId = header.id!!,
                            teamIdx = teamIdx,
                            playerIdx = playerIdx,
                            brawlStarsTag = player.brawlStarsTag,
                            name = player.name,
                            brawlerBrawlStarsId = player.brawler.brawlStarsId,
                            brawlerName = player.brawler.name!!,
                            brawlerPower = player.brawler.power,
                            brawlerTrophies = player.brawler.trophies,
                            brawlerTrophyChange = player.brawler.trophyChange!!,
                            stats =
                                player.stats?.let { stats ->
                                    CollectionBattleTeamPlayerStatsEmbeddable(
                                        kills = stats.kills,
                                        deaths = stats.deaths,
                                        damageDealt = stats.damageDealt,
                                        healing = stats.healing,
                                        damageTaken = stats.damageTaken,
                                        modeStat =
                                            stats.modeStat?.let {
                                                CollectionBattleTeamPlayerModeStatEmbeddable(type = it.type, value = it.value)
                                            },
                                    )
                                },
                            bannedBrawler =
                                player.bannedBrawler?.let {
                                    CollectionBattleTeamPlayerBannedBrawlerEmbeddable(brawlStarsId = it.brawlStarsId, name = it.name)
                                },
                        )
                    }
                }
            val rows = findTeamPlayerRows(CollectionBattleTeamPlayerTable.RESULT, battleAt)
            assertThat(rows).hasSize(6)
            assertThat(rows.map { it.teamIdx to it.playerIdx })
                .containsExactly(0 to 0, 0 to 1, 0 to 2, 1 to 0, 1 to 1, 1 to 2)
            assertThat(rows).containsExactlyElementsOf(expected)
            assertThat(rows.map { Triple(it.stats != null, it.stats?.modeStat != null, it.bannedBrawler != null) })
                .containsExactly(
                    Triple(true, true, true),
                    Triple(true, true, true),
                    Triple(true, false, false),
                    Triple(false, false, true),
                    Triple(false, false, false),
                    Triple(true, true, true),
                )
        }

        @Test
        fun `순위 전투의 팀원 행도 넣는다`() {
            val battleAt = recentBattleAt()
            val battle =
                createRankBattle(
                    battleKey = "rank-rows-battle-key",
                    battleAt = battleAt,
                    playerBrawlStarsTag = "#SOLO1",
                )

            sut.apply(listOf(battle))

            val header = collectionRankBattleRepository.findAll().single()
            assertThat(header.teams).isNull()
            assertThat(header.eventMode).isEqualTo("soloShowdown")
            assertThat(header.trophyChange).isZero()
            val rows = findTeamPlayerRows(CollectionBattleTeamPlayerTable.RANK, battleAt)
            assertThat(rows).hasSize(10)
            assertThat(rows).allSatisfy { assertThat(it.battleId).isEqualTo(header.id) }
            assertThat(rows.map { Triple(it.teamIdx, it.playerIdx, it.brawlStarsTag) })
                .containsExactlyElementsOf((0 until 10).map { Triple(it, 0, "#SOLO${it + 1}") })
            assertThat(countRows(CollectionBattleTeamPlayerTable.RESULT)).isZero()
        }

        @Test
        fun `이미 저장된 전투는 헤더도 팀원 행도 다시 넣지 않는다`() {
            val battleAt = recentBattleAt()
            val savedBattle = createResultBattle(battleKey = "saved-battle-key", battleAt = battleAt, playerBrawlStarsTag = "#A1")
            sut.apply(listOf(savedBattle))
            val savedHeader = collectionResultBattleRepository.findAll().single()
            val newBattle =
                createResultBattle(
                    battleKey = "new-battle-key",
                    battleAt = battleAt,
                    playerBrawlStarsTag = "#T0P0",
                    teams = createTeams(teamCount = 2, teamSize = 3),
                )

            sut.apply(listOf(savedBattle, newBattle))

            val headers = collectionResultBattleRepository.findAll()
            assertThat(headers).hasSize(2)
            val newHeader = headers.single { it.battleKey == "new-battle-key" }
            val rowsByBattleId =
                findTeamPlayerRows(CollectionBattleTeamPlayerTable.RESULT, battleAt).groupBy { it.battleId }
            assertThat(rowsByBattleId.keys).containsExactlyInAnyOrder(savedHeader.id, newHeader.id)
            assertThat(rowsByBattleId[savedHeader.id]!!.map { it.brawlStarsTag })
                .containsExactly("#A1", "#A2", "#A3", "#B4", "#B5", "#B6")
            assertThat(rowsByBattleId[newHeader.id]!!.map { it.brawlStarsTag })
                .containsExactly("#T0P0", "#T0P1", "#T0P2", "#T1P0", "#T1P1", "#T1P2")
        }

        @Test
        fun `새로 넣은 헤더 수를 결과형과 순위형을 합쳐 돌려준다`() {
            val battleAt = recentBattleAt()
            val savedBattle = createResultBattle(battleKey = "saved-battle-key", battleAt = battleAt, playerBrawlStarsTag = "#A1")
            sut.apply(listOf(savedBattle))

            val actual =
                sut.apply(
                    listOf(
                        savedBattle,
                        createResultBattle(battleKey = "new-result-battle-key", battleAt = battleAt, playerBrawlStarsTag = "#A1"),
                        createResultBattle(battleKey = "new-result-battle-key", battleAt = battleAt, playerBrawlStarsTag = "#B4"),
                        createRankBattle(battleKey = "new-rank-battle-key", battleAt = battleAt, playerBrawlStarsTag = "#SOLO1"),
                        createResultBattle(
                            battleKey = "expanded-battle-key",
                            battleAt = battleAt,
                            playerBrawlStarsTag = "#A1",
                            brawlersExpanded = true,
                        ),
                    ),
                )

            assertThat(actual.insertedCount).isEqualTo(2)
        }

        @Test
        fun `한 묶음에 같은 전투 키가 둘이면 헤더 하나와 팀원 행 한 벌만 넣는다`() {
            val battleAt = recentBattleAt()
            val battles =
                listOf(
                    createResultBattle(battleKey = "same-battle-key", battleAt = battleAt, playerBrawlStarsTag = "#A1"),
                    createResultBattle(battleKey = "same-battle-key", battleAt = battleAt, playerBrawlStarsTag = "#B4"),
                )

            sut.apply(battles)

            val header = collectionResultBattleRepository.findAll().single()
            assertThat(header.playerBrawlStarsTag).isEqualTo("#A1")
            val rows = findTeamPlayerRows(CollectionBattleTeamPlayerTable.RESULT, battleAt)
            assertThat(rows).hasSize(6)
            assertThat(rows).allSatisfy { assertThat(it.battleId).isEqualTo(header.id) }
        }

        @Test
        fun `결과형 저장이 실패하면 먼저 넣은 순위형 헤더와 팀원 행도 남지 않는다`() {
            every { teamPlayerRepository.saveAll(CollectionBattleTeamPlayerTable.RESULT, any()) } throws
                IllegalStateException("결과형 팀원 행 저장 실패")
            val battleAt = recentBattleAt()
            val battles =
                listOf(
                    createRankBattle(battleKey = "rollback-rank-battle-key", battleAt = battleAt, playerBrawlStarsTag = "#SOLO1"),
                    createResultBattle(battleKey = "rollback-result-battle-key", battleAt = battleAt, playerBrawlStarsTag = "#A1"),
                )

            assertThatThrownBy { sut.apply(battles) }
                .hasMessageContaining("결과형 팀원 행 저장 실패")

            verify(exactly = 1) {
                teamPlayerRepository.saveAll(CollectionBattleTeamPlayerTable.RANK, match { it.size == 10 })
            }
            assertThat(collectionRankBattleRepository.count()).isZero()
            assertThat(countRows(CollectionBattleTeamPlayerTable.RANK)).isZero()
            assertThat(collectionResultBattleRepository.count()).isZero()
            assertThat(countRows(CollectionBattleTeamPlayerTable.RESULT)).isZero()
        }

        @Test
        fun `팀원 행은 테이블마다 한 번에 넘긴다`() {
            val battleAt = recentBattleAt()
            val battles =
                listOf(
                    createRankBattle(battleKey = "rank-battle-key-1", battleAt = battleAt, playerBrawlStarsTag = "#SOLO1"),
                    createRankBattle(
                        battleKey = "rank-battle-key-2",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#T0P0",
                        teams = createTeams(teamCount = 10, teamSize = 1),
                    ),
                    createResultBattle(battleKey = "result-battle-key-1", battleAt = battleAt, playerBrawlStarsTag = "#A1"),
                    createResultBattle(battleKey = "result-battle-key-2", battleAt = battleAt, playerBrawlStarsTag = "#A1"),
                    createResultBattle(battleKey = "result-battle-key-3", battleAt = battleAt, playerBrawlStarsTag = "#A1"),
                )

            sut.apply(battles)

            verify(exactly = 1) { teamPlayerRepository.saveAll(CollectionBattleTeamPlayerTable.RANK, any()) }
            verify(exactly = 1) { teamPlayerRepository.saveAll(CollectionBattleTeamPlayerTable.RESULT, any()) }
            verifyOrder {
                teamPlayerRepository.saveAll(CollectionBattleTeamPlayerTable.RANK, match { it.size == 20 })
                teamPlayerRepository.saveAll(CollectionBattleTeamPlayerTable.RESULT, match { it.size == 18 })
            }
            assertThat(countRows(CollectionBattleTeamPlayerTable.RANK)).isEqualTo(20)
            assertThat(countRows(CollectionBattleTeamPlayerTable.RESULT)).isEqualTo(18)
        }

        @Test
        fun `순위 헤더 → 순위 팀원 → 결과 헤더 → 결과 팀원 순서로만 건드린다`() {
            val calls = mutableListOf<String>()
            val rankRepository =
                object : CollectionRankBattleJpaRepository by collectionRankBattleRepository {
                    override fun findAllBattleKeysByCollectionRankBattles(
                        collectionRankBattles: Collection<CollectionRankBattleEntity>,
                    ): Set<String> {
                        calls += "순위 헤더 조회"
                        return collectionRankBattleRepository.findAllBattleKeysByCollectionRankBattles(collectionRankBattles)
                    }

                    override fun <S : CollectionRankBattleEntity> saveAll(entities: Iterable<S>): List<S> {
                        calls += "순위 헤더 저장"
                        return collectionRankBattleRepository.saveAll(entities)
                    }
                }
            val resultRepository =
                object : CollectionResultBattleJpaRepository by collectionResultBattleRepository {
                    override fun findAllBattleKeysByCollectionResultBattles(
                        collectionResultBattles: Collection<CollectionResultBattleEntity>,
                    ): Set<String> {
                        calls += "결과 헤더 조회"
                        return collectionResultBattleRepository.findAllBattleKeysByCollectionResultBattles(collectionResultBattles)
                    }

                    override fun <S : CollectionResultBattleEntity> saveAll(entities: Iterable<S>): List<S> {
                        calls += "결과 헤더 저장"
                        return collectionResultBattleRepository.saveAll(entities)
                    }
                }
            every { teamPlayerRepository.saveAll(any(), any()) } answers {
                calls += "${firstArg<CollectionBattleTeamPlayerTable>().name} 팀원 저장"
                callOriginal()
            }
            val applier =
                CollectionBattleAggregateApplier(
                    clock = clock,
                    collectionRankBattleRepository = rankRepository,
                    collectionResultBattleRepository = resultRepository,
                    collectionBattleTeamPlayerRepository = teamPlayerRepository,
                    collectionEventModeSnapshot = collectionEventModeSnapshot,
                )
            val battleAt = recentBattleAt()
            val battles =
                listOf(
                    createResultBattle(battleKey = "order-result-battle-key", battleAt = battleAt, playerBrawlStarsTag = "#A1"),
                    createRankBattle(battleKey = "order-rank-battle-key", battleAt = battleAt, playerBrawlStarsTag = "#SOLO1"),
                )

            applier.apply(battles)

            assertThat(calls).containsExactly(
                "순위 헤더 조회",
                "순위 헤더 저장",
                "RANK 팀원 저장",
                "결과 헤더 조회",
                "결과 헤더 저장",
                "RESULT 팀원 저장",
            )
            assertThat(collectionRankBattleRepository.count()).isEqualTo(1)
            assertThat(collectionResultBattleRepository.count()).isEqualTo(1)
        }
    }

    @Nested
    inner class `apply 최저 트로피` {
        @Test
        fun `트로피전은 한 명이라도 1000 미만이면 저장하지 않는다`() {
            // given
            val battle =
                createResultBattle(
                    battleKey = "trophy-999-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#A1",
                    teams = createTeam3v3(lastPlayerTrophies = 999),
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionResultBattleRepository.count()).isZero()
        }

        @Test
        fun `트로피전은 가장 낮은 플레이어가 1000 이면 저장한다`() {
            // given
            val battle =
                createResultBattle(
                    battleKey = "trophy-1000-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#A1",
                    teams = createTeam3v3(lastPlayerTrophies = 1000),
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionResultBattleRepository.count()).isEqualTo(1)
        }

        @Test
        fun `경쟁전은 한 명이라도 신화 1 미만이면 저장하지 않는다`() {
            // given
            val battle =
                createResultBattle(
                    battleKey = "ranked-diamond-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#A1",
                    teams = createTeam3v3(lastPlayerTrophies = RankedRank.DIAMOND_3.value),
                    type = "soloRanked",
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionResultBattleRepository.count()).isZero()
        }

        @Test
        fun `경쟁전은 가장 낮은 플레이어가 신화 1 이면 저장한다`() {
            // given
            val battle =
                createResultBattle(
                    battleKey = "ranked-mythic-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#A1",
                    teams = createTeam3v3(lastPlayerTrophies = RankedRank.MYTHIC_1.value),
                    type = "soloRanked",
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionResultBattleRepository.count()).isEqualTo(1)
        }

        @Test
        fun `친선전은 트로피가 충분해도 저장하지 않는다`() {
            // given
            val battle =
                createResultBattle(
                    battleKey = "friendly-battle-key",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#A1",
                    teams = createTeam3v3(lastPlayerTrophies = 1000),
                    type = "friendly",
                )

            // when
            sut.apply(listOf(battle))

            // then
            assertThat(collectionResultBattleRepository.count()).isZero()
        }
    }

    @Nested
    inner class `apply 중복 브롤러` {
        @Test
        fun `양 팀에 같은 브롤러가 있는 전투는 저장하지 않는다`() {
            val battleAt = recentBattleAt()
            val teams = createTeam3v3()
            val duplicated =
                listOf(
                    teams[0],
                    teams[1].mapIndexed { idx, player ->
                        if (idx == 0) {
                            BattleTeamPlayer(
                                brawlStarsTag = player.brawlStarsTag,
                                name = player.name,
                                brawler =
                                    BattleTeamPlayerBrawler(
                                        brawlStarsId = teams[0][0].brawler.brawlStarsId,
                                        name = teams[0][0].brawler.name,
                                        power = player.brawler.power,
                                        trophies = player.brawler.trophies,
                                        trophyChange = player.brawler.trophyChange,
                                    ),
                            )
                        } else {
                            player
                        }
                    },
                )
            val battles =
                listOf(
                    createResultBattle(
                        battleKey = "duplicated-brawler-battle-key",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#A1",
                        teams = duplicated,
                    ),
                    createResultBattle(battleKey = "normal-battle-key", battleAt = battleAt, playerBrawlStarsTag = "#A1"),
                )

            sut.apply(battles)

            assertThat(collectionResultBattleRepository.findAll().map { it.battleKey }).containsExactly("normal-battle-key")
            assertThat(countRows(CollectionBattleTeamPlayerTable.RESULT)).isEqualTo(6)
        }
    }

    @Nested
    inner class `apply 수집 필터의 수` {
        @Test
        fun `거른 전투를 처음 걸린 이유와 결과 유형으로 세고 통과한 전투는 유형별 대상으로 센다`() {
            // given
            val battleAt = recentBattleAt()
            val staleAt = clock.instant().minus(Duration.ofDays(8))
            val battles =
                listOf(
                    createResultBattle(battleKey = "stale-result", battleAt = staleAt, playerBrawlStarsTag = "#A1"),
                    createRankBattle(battleKey = "stale-rank", battleAt = staleAt, playerBrawlStarsTag = "#SOLO1"),
                    createResultBattle(
                        battleKey = "expanded-duel",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#DUEL0",
                        teams = createDuelTeams(),
                        modeBrawlStarsId = 24L,
                        mode = "duels",
                        brawlersExpanded = true,
                    ),
                    withoutEvent(createResultBattle(battleKey = "missing-event", battleAt = battleAt, playerBrawlStarsTag = "#A1")),
                    createResultBattle(battleKey = "friendly", battleAt = battleAt, playerBrawlStarsTag = "#A1", type = "friendly"),
                    createResultBattle(
                        battleKey = "duplicate-brawler",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#A1",
                        teams = createDuplicateBrawlerTeam3v3(),
                    ),
                    createRankBattle(
                        battleKey = "showdown-999",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#SOLO1",
                        type = "ranked",
                        teams = createSoloTeams(lastPlayerTrophies = 999),
                    ),
                    createResultBattle(
                        battleKey = "ranked-diamond",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#A1",
                        teams = createTeam3v3(lastPlayerTrophies = RankedRank.DIAMOND_3.value),
                        type = "soloRanked",
                    ),
                    createResultBattle(
                        battleKey = "wipeout",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#A1",
                        modeBrawlStarsId = 25L,
                        mode = "wipeout",
                    ),
                    createRankBattle(
                        battleKey = "showdown-9-teams",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#T0P0",
                        teams = createTeams(teamCount = 9, teamSize = 1),
                    ),
                    createRankBattle(
                        battleKey = "showdown-no-rank",
                        battleAt = battleAt,
                        playerBrawlStarsTag = "#SOLO1",
                        battleRank = null,
                        result = "victory",
                    ),
                    createRankBattle(battleKey = "showdown-target", battleAt = battleAt, playerBrawlStarsTag = "#SOLO1"),
                    createResultBattle(battleKey = "result-target", battleAt = battleAt, playerBrawlStarsTag = "#A1"),
                )

            // when
            val actual = sut.apply(battles)

            // then
            assertThat(actual.filterCounts).isEqualTo(
                CollectionBattleFilterCounts(
                    targetRankBattles = 1,
                    targetResultBattles = 1,
                    filteredBattles =
                        mapOf(
                            Filtered(BattleEventModeResultType.RESULT, CollectionBattleFilterReason.AGE) to 1L,
                            Filtered(BattleEventModeResultType.RANK, CollectionBattleFilterReason.AGE) to 1L,
                            Filtered(null, CollectionBattleFilterReason.EXPANDED) to 1L,
                            Filtered(null, CollectionBattleFilterReason.MISSING_EVENT) to 1L,
                            Filtered(BattleEventModeResultType.RESULT, CollectionBattleFilterReason.FRIENDLY) to 1L,
                            Filtered(BattleEventModeResultType.RESULT, CollectionBattleFilterReason.DUPLICATE_BRAWLER) to 1L,
                            Filtered(BattleEventModeResultType.RANK, CollectionBattleFilterReason.MIN_TROPHY) to 1L,
                            Filtered(BattleEventModeResultType.RESULT, CollectionBattleFilterReason.MIN_TROPHY) to 1L,
                            Filtered(null, CollectionBattleFilterReason.MISSING_MODE) to 1L,
                            Filtered(BattleEventModeResultType.RANK, CollectionBattleFilterReason.TEAM_MISMATCH) to 1L,
                            Filtered(BattleEventModeResultType.RANK, CollectionBattleFilterReason.MISSING_RESULT) to 1L,
                        ),
                ),
            )
            // 받은 전투는 대상이거나 이유 하나로 거른 것이다
            val counted =
                actual.filterCounts.targetRankBattles + actual.filterCounts.targetResultBattles +
                    actual.filterCounts.filteredBattles.values
                        .sum()
            assertThat(counted).isEqualTo(battles.size.toLong())
        }

        @Test
        fun `쇼다운 로비가 트로피 하한과 팀 구성에 함께 걸리면 트로피 하한으로만 센다`() {
            // given
            val battle =
                createRankBattle(
                    battleKey = "showdown-999-9-teams",
                    battleAt = recentBattleAt(),
                    playerBrawlStarsTag = "#SOLO1",
                    type = "ranked",
                    // #SOLO1 을 뺀 9팀, 마지막 #SOLO10 이 999
                    teams = createSoloTeams(lastPlayerTrophies = 999).drop(1),
                )

            // when
            val actual = sut.apply(listOf(battle))

            // then
            assertThat(actual.filterCounts.filteredBattles)
                .isEqualTo(mapOf(Filtered(BattleEventModeResultType.RANK, CollectionBattleFilterReason.MIN_TROPHY) to 1L))
        }

        @Test
        fun `대상 수는 이미 있거나 같은 키인 전투를 빼기 전에 센다`() {
            // given
            val battleAt = recentBattleAt()
            sut.apply(listOf(createResultBattle(battleKey = "saved", battleAt = battleAt, playerBrawlStarsTag = "#A1")))

            // when
            val actual =
                sut.apply(
                    listOf(
                        createResultBattle(battleKey = "saved", battleAt = battleAt, playerBrawlStarsTag = "#A1"),
                        createResultBattle(battleKey = "new", battleAt = battleAt, playerBrawlStarsTag = "#A1"),
                        createResultBattle(battleKey = "new", battleAt = battleAt, playerBrawlStarsTag = "#B4"),
                    ),
                )

            // then
            assertThat(actual.insertedCount).isEqualTo(1)
            assertThat(actual.filterCounts).isEqualTo(CollectionBattleFilterCounts(targetResultBattles = 3))
        }
    }

    @Nested
    inner class `apply 순위형 로비 키` {
        private val startAt: Instant = CollectionEventModeType.RANK_LOBBY_START_DATE.atStartOfDay(KOREA_ZONE).toInstant()

        private fun applierAt(now: Instant) =
            CollectionBattleAggregateApplier(
                clock = Clock.fixed(now, KOREA_ZONE),
                collectionRankBattleRepository = collectionRankBattleRepository,
                collectionResultBattleRepository = collectionResultBattleRepository,
                collectionBattleTeamPlayerRepository = teamPlayerRepository,
                collectionEventModeSnapshot = collectionEventModeSnapshot,
            )

        private fun trioAt(
            battleKey: String,
            battleAt: Instant,
            collectorTag: String,
            battleRank: Int,
            teams: List<List<BattleTeamPlayer>>,
        ) = createRankBattle(
            battleKey = battleKey,
            battleAt = battleAt,
            playerBrawlStarsTag = collectorTag,
            modeBrawlStarsId = 38L,
            teams = teams,
            battleRank = battleRank,
        )

        @Test
        fun `시작일 0시의 같은 로비를 다른 팀의 수집자가 차례로 넘기면 로비 키로 한 줄만 저장한다`() {
            val teams = createTeams(teamCount = 4, teamSize = 3)
            val applier = applierAt(startAt.plus(Duration.ofHours(12)))

            applier.apply(
                listOf(trioAt(battleKey = "team-key-0", battleAt = startAt, collectorTag = "#T0P0", battleRank = 1, teams = teams)),
            )
            applier.apply(
                listOf(trioAt(battleKey = "team-key-1", battleAt = startAt, collectorTag = "#T1P0", battleRank = 2, teams = teams)),
            )

            val saved = collectionRankBattleRepository.findAll().single()
            assertThat(saved.playerBrawlStarsTag).isEqualTo("#T0P0")
            assertThat(saved.battleRank).isEqualTo(1)
            assertThat(saved.battleKey).isEqualTo(BattleKeyEmbedded.create(startAt, teams.flatten().map { it.brawlStarsTag }).value)
            assertThat(countRows(CollectionBattleTeamPlayerTable.RANK)).isEqualTo(12)
        }

        @Test
        fun `시작일 이후의 같은 로비가 한 묶음에 둘이면 한 줄만 저장한다`() {
            val teams = createTeams(teamCount = 4, teamSize = 3)

            applierAt(startAt.plus(Duration.ofHours(12)))
                .apply(
                    listOf(
                        trioAt(battleKey = "team-key-0", battleAt = startAt, collectorTag = "#T0P0", battleRank = 1, teams = teams),
                        trioAt(battleKey = "team-key-1", battleAt = startAt, collectorTag = "#T1P0", battleRank = 2, teams = teams),
                    ),
                )

            assertThat(collectionRankBattleRepository.findAll().single().playerBrawlStarsTag).isEqualTo("#T0P0")
        }

        @Test
        fun `시작일 0시 1초 전의 같은 로비는 팀 키로 팀마다 저장한다`() {
            val teams = createTeams(teamCount = 4, teamSize = 3)
            val battleAt = startAt.minusSeconds(1)
            val applier = applierAt(startAt.plus(Duration.ofHours(12)))

            applier.apply(
                listOf(trioAt(battleKey = "team-key-0", battleAt = battleAt, collectorTag = "#T0P0", battleRank = 1, teams = teams)),
            )
            applier.apply(
                listOf(trioAt(battleKey = "team-key-1", battleAt = battleAt, collectorTag = "#T1P0", battleRank = 2, teams = teams)),
            )

            assertThat(collectionRankBattleRepository.findAll().map { it.battleKey }).containsExactlyInAnyOrder("team-key-0", "team-key-1")
        }
    }

    private fun findTeamPlayerRows(
        table: CollectionBattleTeamPlayerTable,
        battleAt: Instant,
    ): List<CollectionBattleTeamPlayerRow> =
        teamPlayerRepository.findAll(
            table = table,
            battleDates = listOf(battleAt.toKoreaLocalDate()),
            fromBattleId = 0L,
            toBattleId = Long.MAX_VALUE,
        )

    private fun countRows(table: CollectionBattleTeamPlayerTable): Long =
        jdbcTemplate.queryForObject("select count(*) from ${table.tableName}", Long::class.java)!!

    private fun recentBattleAt(): Instant = clock.instant().minus(Duration.ofHours(1))

    private fun createRankBattle(
        battleKey: String,
        battleAt: Instant,
        playerBrawlStarsTag: String,
        modeBrawlStarsId: Long = 6L,
        teams: List<List<BattleTeamPlayer>> = createSoloTeams(),
        battleRank: Int? = 1,
        result: String? = null,
        type: String = "soloRanked",
    ) = Battle(
        battleKey = battleKey,
        battleAt = battleAt,
        event =
            BattleEvent(
                brawlStarsId = 10000001L,
                modeBrawlStarsName = "soloShowdown",
                modeBrawlStarsId = modeBrawlStarsId,
                map = "Flying Fantasies",
            ),
        mode = "soloShowdown",
        type = type,
        result = result,
        duration = 117,
        starPlayerBrawlStarsTag = null,
        playerBrawlStarsTag = playerBrawlStarsTag,
        battleRank = battleRank,
        trophyChange = null,
        teams = teams,
    )

    private fun createResultBattle(
        battleKey: String,
        battleAt: Instant,
        playerBrawlStarsTag: String,
        teams: List<List<BattleTeamPlayer>> = createTeam3v3(),
        modeBrawlStarsId: Long = 20L,
        mode: String = "knockout",
        battleRank: Int? = null,
        result: String? = "victory",
        brawlersExpanded: Boolean = false,
        trophyChange: Int? = 8,
        duration: Int? = 117,
        type: String = "ranked",
    ) = Battle(
        battleKey = battleKey,
        battleAt = battleAt,
        event =
            BattleEvent(
                brawlStarsId = 10000001L,
                modeBrawlStarsName = mode,
                modeBrawlStarsId = modeBrawlStarsId,
                map = "Flaring Phoenix",
            ),
        mode = mode,
        type = type,
        result = result,
        duration = duration,
        starPlayerBrawlStarsTag = null,
        playerBrawlStarsTag = playerBrawlStarsTag,
        battleRank = battleRank,
        trophyChange = trophyChange,
        teams = teams,
        brawlersExpanded = brawlersExpanded,
    )

    private fun createTeams(
        teamCount: Int,
        teamSize: Int,
    ): List<List<BattleTeamPlayer>> =
        (0 until teamCount).map { teamIdx ->
            (0 until teamSize).map { playerIdx ->
                // 브롤러 ID 가 전투 안에서 고유해야 브롤러 중복 검사가 아니라 모드·팀 구성 검사로 걸러진다
                val idx = teamIdx * teamSize + playerIdx + 1
                BattleTeamPlayer(
                    brawlStarsTag = "#T${teamIdx}P$playerIdx",
                    name = "t${teamIdx}p$playerIdx",
                    brawler =
                        BattleTeamPlayerBrawler(
                            brawlStarsId = 10000000L + idx,
                            name = "brawler$idx",
                            power = 11,
                            trophies = 2000,
                            trophyChange = null,
                        ),
                )
            }
        }

    // BattleBuilder 가 듀얼을 펼친 모양이다 — 플레이어 1명이 같은 태그로 브롤러 3개를 낸 팀 2개
    private fun createDuelTeams(): List<List<BattleTeamPlayer>> =
        (0 until 2).map { teamIdx ->
            (0 until 3).map { brawlerIdx ->
                val idx = teamIdx * 3 + brawlerIdx + 1
                BattleTeamPlayer(
                    brawlStarsTag = "#DUEL$teamIdx",
                    name = "duel$teamIdx",
                    brawler =
                        BattleTeamPlayerBrawler(
                            brawlStarsId = 10000000L + idx,
                            name = "brawler$idx",
                            power = 11,
                            trophies = 2000,
                            trophyChange = null,
                        ),
                )
            }
        }

    // lastPlayerTrophies 는 마지막 플레이어(#SOLO10)의 트로피다. 나머지 아홉은 2000 이다
    private fun createSoloTeams(lastPlayerTrophies: Int = 2000): List<List<BattleTeamPlayer>> =
        (1..10).map { idx ->
            listOf(
                BattleTeamPlayer(
                    brawlStarsTag = "#SOLO$idx",
                    name = "solo$idx",
                    brawler =
                        BattleTeamPlayerBrawler(
                            brawlStarsId = 10000000L + idx,
                            name = "brawler$idx",
                            power = 11,
                            trophies = if (idx == 10) lastPlayerTrophies else 2000,
                            trophyChange = null,
                        ),
                ),
            )
        }

    // lastPlayerTrophies 는 마지막 플레이어(#B6)의 트로피다. 나머지 다섯은 1500 이다
    private fun createTeam3v3(lastPlayerTrophies: Int = 1500): List<List<BattleTeamPlayer>> =
        listOf(
            (1..3).map { idx ->
                BattleTeamPlayer(
                    brawlStarsTag = "#A$idx",
                    name = "a$idx",
                    brawler =
                        BattleTeamPlayerBrawler(
                            brawlStarsId = 10000000L + idx,
                            name = "brawler$idx",
                            power = 11,
                            trophies = 1500,
                            trophyChange = null,
                        ),
                )
            },
            (4..6).map { idx ->
                BattleTeamPlayer(
                    brawlStarsTag = "#B$idx",
                    name = "b$idx",
                    brawler =
                        BattleTeamPlayerBrawler(
                            brawlStarsId = 10000000L + idx,
                            name = "brawler$idx",
                            power = 11,
                            trophies = if (idx == 6) lastPlayerTrophies else 1500,
                            trophyChange = null,
                        ),
                )
            },
        )

    // #B4 가 #A1 과 같은 브롤러를 낸 3대3
    private fun createDuplicateBrawlerTeam3v3(): List<List<BattleTeamPlayer>> {
        val teams = createTeam3v3()
        val duplicated = teams[0][0].brawler
        val b4 = teams[1][0]
        return listOf(
            teams[0],
            listOf(
                BattleTeamPlayer(
                    brawlStarsTag = b4.brawlStarsTag,
                    name = b4.name,
                    brawler =
                        BattleTeamPlayerBrawler(
                            brawlStarsId = duplicated.brawlStarsId,
                            name = duplicated.name,
                            power = b4.brawler.power,
                            trophies = b4.brawler.trophies,
                            trophyChange = b4.brawler.trophyChange,
                        ),
                ),
            ) + teams[1].drop(1),
        )
    }

    private fun withoutEvent(battle: Battle) =
        Battle(
            battleKey = battle.battleKey,
            battleAt = battle.battleAt,
            event = null,
            mode = battle.mode,
            type = battle.type,
            result = battle.result,
            duration = battle.duration,
            starPlayerBrawlStarsTag = battle.starPlayerBrawlStarsTag,
            playerBrawlStarsTag = battle.playerBrawlStarsTag,
            battleRank = battle.battleRank,
            trophyChange = battle.trophyChange,
            teams = battle.teams,
            brawlersExpanded = battle.brawlersExpanded,
        )

    private fun createTeam3v3WithStats(): List<List<BattleTeamPlayer>> =
        (0 until 2).map { teamIdx ->
            (0 until 3).map { playerIdx ->
                val idx = teamIdx * 3 + playerIdx + 1
                BattleTeamPlayer(
                    brawlStarsTag = "#AAA$idx",
                    name = "alpha$idx",
                    brawler =
                        BattleTeamPlayerBrawler(
                            brawlStarsId = 10000000L + idx,
                            name = "brawler$idx",
                            power = 10 + idx,
                            trophies = 1500 + idx,
                            trophyChange = idx - 3,
                        ),
                    stats =
                        if (idx == 4 || idx == 5) {
                            null
                        } else {
                            BattleTeamPlayerStats(
                                kills = idx,
                                deaths = idx + 10,
                                damageDealt = idx * 1000,
                                healing = idx * 100,
                                damageTaken = idx * 500,
                                modeStat = if (idx == 3) null else BattleTeamPlayerModeStat(type = "modeStat$idx", value = idx * 7),
                            )
                        },
                    bannedBrawler =
                        if (idx == 3 || idx == 5) {
                            null
                        } else {
                            BattleTeamPlayerBannedBrawler(
                                brawlStarsId = 16000000L + idx,
                                name = "banned$idx",
                            )
                        },
                )
            }
        }
}
