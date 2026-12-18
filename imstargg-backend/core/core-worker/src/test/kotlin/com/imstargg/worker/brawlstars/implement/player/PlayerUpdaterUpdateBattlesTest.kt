package com.imstargg.worker.brawlstars.implement.player

import com.imstargg.CoreWorkerContextTest
import com.imstargg.client.brawlstars.response.BrawlerStatResponse
import com.imstargg.client.brawlstars.response.PlayerClubResponse
import com.imstargg.client.brawlstars.response.PlayerIconResponse
import com.imstargg.client.brawlstars.response.PlayerResponse
import com.imstargg.infrastructure.db.core.brawlstars.battle.BattleTeamPlayerBannedBrawlerEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.battle.BattleTeamPlayerModeStatEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.battle.BattleTeamPlayerStatsEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.battle.repository.BattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.battle.repository.BattleTeamPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BattleEntityFixture.Companion.aBattleEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import com.imstargg.worker.brawlstars.domain.Battle
import com.imstargg.worker.brawlstars.domain.BattleEvent
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayer
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayerBannedBrawler
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayerBrawler
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayerModeStat
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayerStats
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Instant

class PlayerUpdaterUpdateBattlesTest(
    private val sut: PlayerUpdater,
    private val cleanUp: CleanUp,
    private val playerRepository: PlayerJpaRepository,
    private val battleRepository: BattleJpaRepository,
    private val battleTeamPlayerRepository: BattleTeamPlayerJpaRepository,
) : CoreWorkerContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `기존_배틀이_없으면_모든_배틀을_저장한다`() {
        // given
        val tag = "#PLAYER1"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())

        val battles =
            listOf(
                createBattle(tag, Instant.parse("2024-01-01T10:00:00Z")),
                createBattle(tag, Instant.parse("2024-01-01T11:00:00Z")),
            )

        // when
        val result = sut.update(createPlayerResponse(tag), battles)

        // then
        assertThat(result).hasSize(2)
        assertThat(battleRepository.count()).isEqualTo(2)
    }

    @Test
    fun `기존_배틀이_있으면_최신_배틀_이후만_저장한다`() {
        // given
        val tag = "#PLAYER2"
        val player = playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())

        val existingBattleTime = Instant.parse("2024-01-01T12:00:00Z")
        battleRepository.save(createBattleEntity(player, existingBattleTime))

        val battles =
            listOf(
                createBattle(tag, Instant.parse("2024-01-01T11:00:00Z")),
                createBattle(tag, Instant.parse("2024-01-01T12:00:00Z")),
                createBattle(tag, Instant.parse("2024-01-01T13:00:00Z")),
                createBattle(tag, Instant.parse("2024-01-01T14:00:00Z")),
            )

        // when
        val result = sut.update(createPlayerResponse(tag), battles)

        // then
        assertThat(result).hasSize(2)
        assertThat(result.map { it.battleAt.epochSecond }).containsExactlyInAnyOrder(
            Instant.parse("2024-01-01T13:00:00Z").epochSecond,
            Instant.parse("2024-01-01T14:00:00Z").epochSecond,
        )
        assertThat(battleRepository.count()).isEqualTo(3)
    }

    @Test
    fun `저장할_새_배틀이_없으면_빈_리스트를_반환한다`() {
        // given
        val tag = "#PLAYER3"
        val player = playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())

        val existingBattleTime = Instant.parse("2024-01-01T15:00:00Z")
        battleRepository.save(createBattleEntity(player, existingBattleTime))

        val battles =
            listOf(
                createBattle(tag, Instant.parse("2024-01-01T14:00:00Z")),
                createBattle(tag, Instant.parse("2024-01-01T15:00:00Z")),
            )

        // when
        val result = sut.update(createPlayerResponse(tag), battles)

        // then
        assertThat(result).isEmpty()
        assertThat(battleRepository.count()).isEqualTo(1)
    }

    @Test
    fun `최신_배틀과_같은_시각의_미저장_배틀도_저장한다`() {
        // given
        val tag = "#PLAYER4"
        val player = playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())

        val boundaryTime = Instant.parse("2024-01-01T12:00:00Z")
        battleRepository.save(createBattleEntity(player, boundaryTime))

        val battles =
            listOf(
                // 같은 초에 종료됐지만 아직 저장되지 않은 다른 배틀
                createBattle(playerBrawlStarsTag = tag, battleTime = boundaryTime, battleKey = "battle_key_boundary_other"),
                // 이미 저장된 배틀과 같은 키 — 중복 저장 금지
                createBattle(tag, boundaryTime),
                createBattle(tag, Instant.parse("2024-01-01T13:00:00Z")),
            )

        // when
        val result = sut.update(createPlayerResponse(tag), battles)

        // then
        assertThat(result).hasSize(2)
        assertThat(result.map { it.battleKey }).containsExactlyInAnyOrder(
            "battle_key_boundary_other",
            "battle_key_${Instant.parse("2024-01-01T13:00:00Z").epochSecond}",
        )
        assertThat(battleRepository.count()).isEqualTo(3)
    }

    @Test
    fun `배틀의_팀_플레이어를_모두_저장한다`() {
        // given
        val tag = "#PLAYER5"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())

        val battles =
            listOf(
                createBattle(playerBrawlStarsTag = tag, battleTime = Instant.parse("2024-01-01T10:00:00Z"), teams = createTeams()),
                createBattle(playerBrawlStarsTag = tag, battleTime = Instant.parse("2024-01-01T11:00:00Z"), teams = createTeams()),
            )

        // when
        val result = sut.update(createPlayerResponse(tag), battles)

        // then
        assertThat(result).hasSize(2)
        val teamPlayers = battleTeamPlayerRepository.findAll()
        assertThat(teamPlayers).hasSize(12)
        assertThat(teamPlayers.map { it.battle.id }).containsOnly(*battleRepository.findAll().map { it.id }.toTypedArray())
        val first = teamPlayers.first { it.brawlStarsTag == "#TEAM00" }
        assertThat(first.teamIdx).isZero()
        assertThat(first.playerIdx).isZero()
        assertThat(first.name).isEqualTo("Player00")
        assertThat(first.brawler.brawlStarsId).isEqualTo(100L)
        assertThat(first.brawler.name).isEqualTo("Brawler00")
        assertThat(first.brawler.power).isEqualTo(11)
        assertThat(first.brawler.trophies).isEqualTo(500)
        assertThat(first.brawler.trophyChange).isNull()
        assertThat(first.createdAt).isNotNull()
        assertThat(teamPlayers.first { it.brawlStarsTag == "#TEAM11" }.brawler.trophyChange).isEqualTo(8)
    }

    @Test
    fun `브롤러_이름이_null이면_battle_team_player에_null로_저장한다`() {
        // given
        val tag = "#PLAYER6"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())

        val teams =
            createTeams().map { team ->
                team.map { player ->
                    if (player.brawlStarsTag == "#TEAM00") {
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
        val battles = listOf(createBattle(playerBrawlStarsTag = tag, battleTime = Instant.parse("2024-01-01T10:00:00Z"), teams = teams))

        // when
        sut.update(createPlayerResponse(tag), battles)

        // then
        val teamPlayers = battleTeamPlayerRepository.findAll()
        assertThat(teamPlayers).hasSize(6)
        assertThat(teamPlayers.first { it.brawlStarsTag == "#TEAM00" }.brawler.name).isNull()
        assertThat(teamPlayers.first { it.brawlStarsTag == "#TEAM01" }.brawler.name).isEqualTo("Brawler01")
    }

    @Test
    fun `전투의_팀원_stats_와_밴된_브롤러를_저장한다`() {
        val tag = "#PLAYER7"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())

        val teams =
            listOf(
                listOf(
                    BattleTeamPlayer(
                        brawlStarsTag = "#AAA1",
                        name = "alpha1",
                        brawler =
                            BattleTeamPlayerBrawler(
                                brawlStarsId = 16000001L,
                                name = "SHELLY",
                                power = 11,
                                trophies = 500,
                                trophyChange = null,
                            ),
                        stats =
                            BattleTeamPlayerStats(
                                kills = 3,
                                deaths = 2,
                                damageDealt = 25438,
                                healing = 1200,
                                damageTaken = 18021,
                                modeStat = BattleTeamPlayerModeStat(type = "goals", value = 1),
                            ),
                        bannedBrawler = BattleTeamPlayerBannedBrawler(brawlStarsId = 16000022L, name = "TICK"),
                    ),
                ),
            )
        val battles = listOf(createBattle(playerBrawlStarsTag = tag, battleTime = Instant.parse("2024-01-01T10:00:00Z"), teams = teams))

        sut.update(createPlayerResponse(tag), battles)

        val saved = battleTeamPlayerRepository.findAll().single()
        assertThat(saved.stats).isEqualTo(
            BattleTeamPlayerStatsEmbeddable(
                kills = 3,
                deaths = 2,
                damageDealt = 25438,
                healing = 1200,
                damageTaken = 18021,
                modeStat = BattleTeamPlayerModeStatEmbeddable("goals", 1),
            ),
        )
        assertThat(saved.bannedBrawler).isEqualTo(BattleTeamPlayerBannedBrawlerEmbeddable(16000022L, "TICK"))
    }

    @Test
    fun `stats_와_밴된_브롤러가_없는_전투는_null_로_저장한다`() {
        val tag = "#PLAYER8"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
        val battles =
            listOf(createBattle(playerBrawlStarsTag = tag, battleTime = Instant.parse("2024-01-01T10:00:00Z"), teams = createTeams()))

        sut.update(createPlayerResponse(tag), battles)

        val teamPlayers = battleTeamPlayerRepository.findAll()
        assertThat(teamPlayers).hasSize(6)
        assertThat(teamPlayers).allSatisfy {
            assertThat(it.stats).isNull()
            assertThat(it.bannedBrawler).isNull()
        }
    }

    @Test
    fun `modeStat_이_없는_stats_와_밴만_있는_팀원은_없는_묶음만_null_로_저장한다`() {
        val tag = "#PLAYER9"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
        val brawler =
            BattleTeamPlayerBrawler(
                brawlStarsId = 16000001L,
                name = "SHELLY",
                power = 11,
                trophies = 500,
                trophyChange = null,
            )
        val teams =
            listOf(
                listOf(
                    BattleTeamPlayer(
                        brawlStarsTag = "#AAA1",
                        name = "alpha1",
                        brawler = brawler,
                        stats = BattleTeamPlayerStats(kills = 1, deaths = 2, damageDealt = 3, healing = 4, damageTaken = 5),
                    ),
                    BattleTeamPlayer(
                        brawlStarsTag = "#AAA2",
                        name = "alpha2",
                        brawler = brawler,
                        bannedBrawler = BattleTeamPlayerBannedBrawler(brawlStarsId = 16000022L, name = ""),
                    ),
                ),
            )
        val battles = listOf(createBattle(playerBrawlStarsTag = tag, battleTime = Instant.parse("2024-01-01T10:00:00Z"), teams = teams))

        sut.update(createPlayerResponse(tag), battles)

        val teamPlayers = battleTeamPlayerRepository.findAll().associateBy { it.brawlStarsTag }
        assertThat(
            teamPlayers.getValue("#AAA1").stats,
        ).isEqualTo(BattleTeamPlayerStatsEmbeddable(kills = 1, deaths = 2, damageDealt = 3, healing = 4, damageTaken = 5))
        assertThat(teamPlayers.getValue("#AAA1").bannedBrawler).isNull()
        assertThat(teamPlayers.getValue("#AAA2").stats).isNull()
        assertThat(teamPlayers.getValue("#AAA2").bannedBrawler).isEqualTo(BattleTeamPlayerBannedBrawlerEmbeddable(16000022L, ""))
    }

    private fun createTeams() =
        (0..1).map { teamIdx ->
            (0..2).map { playerIdx ->
                BattleTeamPlayer(
                    brawlStarsTag = "#TEAM$teamIdx$playerIdx",
                    name = "Player$teamIdx$playerIdx",
                    brawler =
                        BattleTeamPlayerBrawler(
                            brawlStarsId = 100L + teamIdx * 10 + playerIdx,
                            name = "Brawler$teamIdx$playerIdx",
                            power = 11,
                            trophies = 500,
                            // trophyChange 는 nullable — null 과 값 케이스를 모두 태운다
                            trophyChange = if (teamIdx == 0) null else 8,
                        ),
                )
            }
        }

    private fun createPlayerResponse(tag: String) =
        PlayerResponse(
            tag = tag,
            name = "Test",
            nameColor = "0xff0000ff",
            icon = PlayerIconResponse(id = 1L),
            trophies = 1000,
            highestTrophies = 1200,
            expLevel = 50,
            expPoints = 5000,
            isQualifiedFromChampionshipChallenge = false,
            victories3vs3 = 10,
            victoriesSolo = 5,
            victoriesDuo = 3,
            bestRoboRumbleTime = 0,
            bestTimeAsBigBrawler = 0,
            totalPrestigeLevel = 0,
            club = PlayerClubResponse(tag = "#CLUBTEST", name = "Test Club"),
            brawlers = emptyList<BrawlerStatResponse>(),
        )

    private fun createBattleEntity(
        player: PlayerEntity,
        battleTime: Instant,
    ) = aBattleEntity()
        .withBattleKey("battle_key_${battleTime.epochSecond}")
        .withBattleAt(battleTime)
        .withPlayer(player)
        .withBattleRank(null)
        .withTrophyChange(8)
        .build()

    private fun createBattle(
        playerBrawlStarsTag: String,
        battleTime: Instant,
        battleKey: String = "battle_key_${battleTime.epochSecond}",
        teams: List<List<BattleTeamPlayer>> = emptyList(),
    ) = Battle(
        battleKey = battleKey,
        battleAt = battleTime,
        event =
            BattleEvent(
                brawlStarsId = 1L,
                modeBrawlStarsName = "knockout",
                modeBrawlStarsId = 1L,
                map = "Test Map",
            ),
        mode = "knockout",
        type = "ranked",
        result = "victory",
        duration = 117,
        starPlayerBrawlStarsTag = null,
        playerBrawlStarsTag = playerBrawlStarsTag,
        battleRank = null,
        trophyChange = 8,
        teams = teams,
    )
}
