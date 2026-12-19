package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.client.brawlstars.response.BattleResponse
import com.imstargg.client.brawlstars.response.BattleResultBannedBrawlerResponse
import com.imstargg.client.brawlstars.response.BattleResultBrawlerResponse
import com.imstargg.client.brawlstars.response.BattleResultLevelResponse
import com.imstargg.client.brawlstars.response.BattleResultPlayerModeStatResponse
import com.imstargg.client.brawlstars.response.BattleResultPlayerResponse
import com.imstargg.client.brawlstars.response.BattleResultPlayerStatsResponse
import com.imstargg.client.brawlstars.response.BattleResultResponse
import com.imstargg.client.brawlstars.response.EventResponse
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.infrastructure.db.core.brawlstars.collection.BattleKeyEmbedded
import com.imstargg.support.datetime.KOREA_ZONE
import com.imstargg.support.datetime.toKoreaLocalDate
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleBannedBrawler
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleTeamPlayerStats
import com.imstargg.worker.brawlstars.implement.BattleBuilder
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.assertj.core.api.Assertions.tuple
import org.junit.jupiter.api.Test
import java.time.OffsetDateTime

class CollectionFullBattleBuilderTest {
    private val battleTime: OffsetDateTime = OffsetDateTime.parse("2026-12-12T10:00:00Z")

    @Test
    fun `결과형 3대3 은 팀 둘에 플레이어마다 한 줄이다`() {
        // given
        val response =
            resultResponse(
                teams =
                    listOf(
                        listOf(player("#A1", 1), player("#A2", 2), player("#A3", 3)),
                        listOf(player("#B1", 4), player("#B2", 5), player("#B3", 6)),
                    ),
            )

        // when
        val battle = CollectionFullBattleBuilder("#A1", response).build()

        // then
        assertThat(battle.teamPlayers)
            .extracting("teamIdx", "playerIdx", "brawlerIdx", "brawlStarsTag", "brawlerBrawlStarsId")
            .containsExactly(
                tuple(0, 0, 0, "#A1", 1L),
                tuple(0, 1, 0, "#A2", 2L),
                tuple(0, 2, 0, "#A3", 3L),
                tuple(1, 0, 0, "#B1", 4L),
                tuple(1, 1, 0, "#B2", 5L),
                tuple(1, 2, 0, "#B3", 6L),
            )
    }

    @Test
    fun `팀 없는 응답은 플레이어마다 한 명짜리 팀이다`() {
        // given
        val players = (0 until 10).map { player("#P$it", it.toLong() + 1) }
        val response = rankResponse(teams = null, players = players, rank = 3)

        // when
        val battle = CollectionFullBattleBuilder("#P0", response).build()

        // then
        assertThat(battle.teamPlayers)
            .extracting("teamIdx", "playerIdx", "brawlerIdx", "brawlStarsTag")
            .containsExactlyElementsOf((0 until 10).map { tuple(it, 0, 0, "#P$it") })
    }

    @Test
    fun `듀얼은 플레이어 둘에 브롤러 셋씩 여섯 줄이다`() {
        // given
        val response = duelResponse()

        // when
        val battle = CollectionFullBattleBuilder("#D1", response).build()

        // then
        assertThat(battle.teamPlayers)
            .extracting("teamIdx", "playerIdx", "brawlerIdx", "brawlStarsTag", "brawlerBrawlStarsId")
            .containsExactly(
                tuple(0, 0, 0, "#D1", 11L),
                tuple(0, 0, 1, "#D1", 12L),
                tuple(0, 0, 2, "#D1", 13L),
                tuple(1, 0, 0, "#D2", 21L),
                tuple(1, 0, 1, "#D2", 22L),
                tuple(1, 0, 2, "#D2", 23L),
            )
        assertThat(battle.hasBrawlerList).isTrue()
    }

    @Test
    fun `길이 1 배열로 온 플레이어는 한 줄이고 브롤러 목록 표시가 참이다`() {
        // given
        val response =
            resultResponse(
                teams =
                    listOf(
                        listOf(listPlayer("#D1", listOf(brawler(11)))),
                        listOf(listPlayer("#D2", listOf(brawler(21)))),
                    ),
            )

        // when
        val battle = CollectionFullBattleBuilder("#D1", response).build()

        // then
        assertThat(battle.teamPlayers)
            .extracting("teamIdx", "playerIdx", "brawlerIdx", "brawlerBrawlStarsId")
            .containsExactly(tuple(0, 0, 0, 11L), tuple(1, 0, 0, 21L))
        assertThat(battle.hasBrawlerList).isTrue()
    }

    @Test
    fun `브롤러를 하나로 받은 전투는 브롤러 목록 표시가 거짓이다`() {
        // given
        val response = resultResponse(teams = listOf(listOf(player("#A1", 1)), listOf(player("#B1", 2))))

        // when
        val battle = CollectionFullBattleBuilder("#A1", response).build()

        // then
        assertThat(battle.hasBrawlerList).isFalse()
    }

    @Test
    fun `전투 키의 태그는 플레이어마다 한 번이다`() {
        // given
        val response = duelResponse()

        // when
        val battle = CollectionFullBattleBuilder("#D1", response).build()

        // then
        assertThat(battle.battleKey).isEqualTo(BattleKeyEmbedded.create(battleTime.toInstant(), listOf("#D1", "#D2")).value)
    }

    @Test
    fun `순위형의 전투 키는 모든 팀의 태그로 만든다`() {
        // given
        val response = trioShowdownResponse()
        val allTags =
            response.battle.teams!!
                .flatten()
                .map { it.tag }

        // when
        val fromFirstTeam = CollectionFullBattleBuilder("#T0P0", response).build()
        val fromLastTeam = CollectionFullBattleBuilder("#T3P2", response).build()

        // then
        assertThat(fromFirstTeam.battleKey).isEqualTo(fromLastTeam.battleKey)
        assertThat(fromFirstTeam.battleKey).isEqualTo(BattleKeyEmbedded.create(battleTime.toInstant(), allTags).value)
    }

    @Test
    fun `결과형의 전투 키는 통계 원본의 키와 같다`() {
        // given
        val response =
            resultResponse(
                teams =
                    listOf(
                        listOf(player("#A1", 1), player("#A2", 2), player("#A3", 3)),
                        listOf(player("#B1", 4), player("#B2", 5), player("#B3", 6)),
                    ),
            )

        // when
        val battle = CollectionFullBattleBuilder("#A1", response).build()

        // then
        assertThat(battle.battleKey).isEqualTo(BattleBuilder("#A1", response).build().battleKey)
    }

    @Test
    fun `수치와 밴은 순번 0 줄에만 있다`() {
        // given
        val response =
            resultResponse(
                teams =
                    listOf(
                        listOf(
                            listPlayer(
                                tag = "#D1",
                                brawlers = listOf(brawler(11), brawler(12), brawler(13)),
                                stats = stats(modeStat = BattleResultPlayerModeStatResponse(type = "goals", value = 2)),
                                bannedBrawler = BattleResultBannedBrawlerResponse(id = 99, name = "SHELLY"),
                            ),
                        ),
                        listOf(listPlayer("#D2", listOf(brawler(21), brawler(22), brawler(23)))),
                    ),
            )

        // when
        val battle = CollectionFullBattleBuilder("#D1", response).build()

        // then
        val rows = battle.teamPlayers.filter { it.brawlStarsTag == "#D1" }
        assertThat(
            rows[0].stats,
        ).isEqualTo(
            CollectionFullBattleTeamPlayerStats(
                kills = 5,
                deaths = 2,
                damageDealt = 3000,
                healing = 400,
                damageTaken = 2500,
                modeStatType = "goals",
                modeStatValue = 2,
            ),
        )
        assertThat(rows[0].bannedBrawler).isEqualTo(CollectionFullBattleBannedBrawler(99, "SHELLY"))
        assertThat(rows.drop(1)).allSatisfy {
            assertThat(it.stats).isNull()
            assertThat(it.bannedBrawler).isNull()
        }
    }

    @Test
    fun `트로피 변화가 0 이면 0 이고 없으면 null 이다`() {
        // given
        val zero =
            resultResponse(
                teams =
                    listOf(
                        listOf(player(tag = "#A1", brawlerId = 1, trophyChange = 0)),
                        listOf(player(tag = "#B1", brawlerId = 2, trophyChange = 0)),
                    ),
                trophyChange = 0,
            )
        val missing =
            resultResponse(
                teams =
                    listOf(
                        listOf(player(tag = "#A1", brawlerId = 1, trophyChange = null)),
                        listOf(player(tag = "#B1", brawlerId = 2, trophyChange = null)),
                    ),
                trophyChange = null,
            )

        // when
        val zeroBattle = CollectionFullBattleBuilder("#A1", zero).build()
        val missingBattle = CollectionFullBattleBuilder("#A1", missing).build()

        // then
        assertThat(zeroBattle.trophyChange).isEqualTo(0)
        assertThat(zeroBattle.teamPlayers).allSatisfy { assertThat(it.brawlerTrophyChange).isEqualTo(0) }
        assertThat(missingBattle.trophyChange).isNull()
        assertThat(missingBattle.teamPlayers).allSatisfy { assertThat(it.brawlerTrophyChange).isNull() }
    }

    @Test
    fun `타입과 맵과 결과가 없는 전투도 만든다`() {
        // given
        val response =
            response(
                event = EventResponse(id = 0, mode = "lastStand", modeId = 70, map = null),
                battle =
                    BattleResultResponse(
                        mode = "lastStand",
                        type = null,
                        result = null,
                        duration = null,
                        rank = null,
                        trophyChange = null,
                        starPlayer = null,
                        teams =
                            listOf(
                                listOf(
                                    player(
                                        tag = "#L1",
                                        brawlerId = 1,
                                        bannedBrawler = BattleResultBannedBrawlerResponse(id = 99, name = null),
                                    ),
                                    player(tag = "#L2", brawlerId = 2, brawlerName = null),
                                    player("#L3", 3),
                                ),
                            ),
                        players = null,
                        level = BattleResultLevelResponse(id = 2, name = "Hard"),
                    ),
            )

        // when
        val battle = CollectionFullBattleBuilder("#L1", response).build()

        // then
        assertThat(battle.eventBrawlStarsId).isEqualTo(0L)
        assertThat(battle.eventModeBrawlStarsId).isEqualTo(70L)
        assertThat(battle.eventMode).isEqualTo("lastStand")
        assertThat(battle.eventMap).isNull()
        assertThat(battle.mode).isEqualTo("lastStand")
        assertThat(battle.type).isNull()
        assertThat(battle.result).isNull()
        assertThat(battle.battleRank).isNull()
        assertThat(battle.duration).isNull()
        assertThat(battle.trophyChange).isNull()
        assertThat(battle.starPlayerBrawlStarsTag).isNull()
        assertThat(battle.levelBrawlStarsId).isEqualTo(2)
        assertThat(battle.levelName).isEqualTo("Hard")
        assertThat(battle.teamPlayers).hasSize(3)
        // 밴의 이름과 브롤러 이름도 없으면 빈 문자열이 아니라 null 이다
        assertThat(battle.teamPlayers[0].bannedBrawler).isEqualTo(CollectionFullBattleBannedBrawler(99, null))
        assertThat(battle.teamPlayers[1].brawlerName).isNull()
    }

    @Test
    fun `난이도를 번호와 이름으로 옮긴다`() {
        // given
        val withLevel =
            resultResponse(
                teams = listOf(listOf(player("#A1", 1)), listOf(player("#B1", 2))),
                level = BattleResultLevelResponse(id = 4, name = "Expert"),
            )
        val withoutLevel = resultResponse(teams = listOf(listOf(player("#A1", 1)), listOf(player("#B1", 2))), level = null)

        // when
        val battle = CollectionFullBattleBuilder("#A1", withLevel).build()
        val battleWithoutLevel = CollectionFullBattleBuilder("#A1", withoutLevel).build()

        // then
        assertThat(battle.levelBrawlStarsId).isEqualTo(4)
        assertThat(battle.levelName).isEqualTo("Expert")
        assertThat(battleWithoutLevel.levelBrawlStarsId).isNull()
        assertThat(battleWithoutLevel.levelName).isNull()
    }

    @Test
    fun `번호가 0 인 밴과 종류 없는 모드 수치는 없는 것으로 본다`() {
        // given
        val response =
            resultResponse(
                teams =
                    listOf(
                        listOf(
                            player(
                                tag = "#A1",
                                brawlerId = 1,
                                stats = stats(modeStat = BattleResultPlayerModeStatResponse(type = null, value = 3)),
                                bannedBrawler = BattleResultBannedBrawlerResponse(id = 0, name = null),
                            ),
                        ),
                        listOf(
                            player(
                                tag = "#B1",
                                brawlerId = 2,
                                stats = stats(modeStat = BattleResultPlayerModeStatResponse(type = "", value = 4)),
                            ),
                        ),
                    ),
            )

        // when
        val battle = CollectionFullBattleBuilder("#A1", response).build()

        // then
        assertThat(battle.teamPlayers).allSatisfy {
            assertThat(it.bannedBrawler).isNull()
            assertThat(it.stats?.modeStatType).isNull()
            assertThat(it.stats?.modeStatValue).isNull()
            assertThat(it.stats?.kills).isEqualTo(5)
        }
    }

    @Test
    fun `수치가 없는 플레이어는 수치가 null 이다`() {
        // given
        val response =
            resultResponse(
                teams =
                    listOf(
                        listOf(player(tag = "#A1", brawlerId = 1, stats = stats())),
                        listOf(player(tag = "#B1", brawlerId = 2, stats = null)),
                    ),
            )

        // when
        val battle = CollectionFullBattleBuilder("#A1", response).build()

        // then
        assertThat(battle.teamPlayers.single { it.brawlStarsTag == "#A1" }.stats).isNotNull()
        assertThat(battle.teamPlayers.single { it.brawlStarsTag == "#B1" }.stats).isNull()
    }

    @Test
    fun `팀도 플레이어도 없으면 만들지 못한다`() {
        // given
        val response = resultResponse(teams = null, players = null)

        // when
        val thrown = catchThrowableOfType(IllegalArgumentException::class.java) { CollectionFullBattleBuilder("#A1", response).build() }

        // then
        assertThat(thrown).isNotNull()
    }

    @Test
    fun `팀이나 플레이어나 브롤러 목록이 비어 있으면 만들지 못한다`() {
        // given
        val responses =
            listOf(
                resultResponse(teams = emptyList(), players = null),
                resultResponse(teams = listOf(listOf(player("#A1", 1)), emptyList()), players = null),
                resultResponse(teams = null, players = emptyList()),
                resultResponse(teams = listOf(listOf(listPlayer("#A1", emptyList())), listOf(player("#B1", 2)))),
                // 브롤러를 하나로도 배열로도 받지 못한 플레이어
                resultResponse(teams = listOf(listOf(listPlayer("#A1", null)), listOf(player("#B1", 2)))),
            )

        // when
        val thrown =
            responses.map { response ->
                catchThrowableOfType(IllegalArgumentException::class.java) { CollectionFullBattleBuilder("#A1", response).build() }
            }

        // then
        assertThat(thrown).hasSize(5).doesNotContainNull()
    }

    @Test
    fun `브롤러가 없거나 빈 배열이라 만들지 못하면 메시지에 플레이어와 전투 응답이 실린다`() {
        // given - 브롤러를 하나로도 배열로도 받지 못한 플레이어와 빈 배열로 받은 플레이어
        val responses =
            listOf(
                resultResponse(teams = listOf(listOf(listPlayer("#A1", null)), listOf(player("#B1", 2)))),
                resultResponse(teams = listOf(listOf(listPlayer("#A1", emptyList())), listOf(player("#B1", 2)))),
            )

        // when
        val messages =
            responses.map { response ->
                catchThrowableOfType(IllegalArgumentException::class.java) { CollectionFullBattleBuilder("#A1", response).build() }
                    .message
            }

        // then
        assertThat(messages).hasSize(2).allSatisfy { message ->
            assertThat(message).contains("player=BattleResultPlayerResponse(tag=#A1", "battleResponse=BattleResponse(")
        }
    }

    @Test
    fun `필터를 통과하는 전투의 값은 지금의 전투 만들기가 읽은 값과 같다`() {
        // given
        val response =
            resultResponse(
                teams =
                    listOf(
                        listOf(
                            player(
                                tag = "#A1",
                                brawlerId = 1,
                                stats = stats(modeStat = BattleResultPlayerModeStatResponse(type = "goals", value = 2)),
                                bannedBrawler = BattleResultBannedBrawlerResponse(id = 91, name = "SHELLY"),
                            ),
                            player(
                                tag = "#A2",
                                brawlerId = 2,
                                stats = stats(),
                                bannedBrawler = BattleResultBannedBrawlerResponse(id = 92, name = "COLT"),
                            ),
                            player(
                                tag = "#A3",
                                brawlerId = 3,
                                stats = stats(),
                                bannedBrawler = BattleResultBannedBrawlerResponse(id = 0, name = null),
                            ),
                        ),
                        listOf(
                            player(
                                tag = "#B1",
                                brawlerId = 4,
                                stats = stats(),
                                bannedBrawler = BattleResultBannedBrawlerResponse(id = 93, name = "BULL"),
                            ),
                            player(
                                tag = "#B2",
                                brawlerId = 5,
                                stats = stats(),
                                bannedBrawler = BattleResultBannedBrawlerResponse(id = 94, name = "JESSIE"),
                            ),
                            player(
                                tag = "#B3",
                                brawlerId = 6,
                                stats = stats(),
                                bannedBrawler = BattleResultBannedBrawlerResponse(id = 95, name = "BROCK"),
                            ),
                        ),
                    ),
                starPlayer = player("#B2", 5),
            )

        // when
        val full = CollectionFullBattleBuilder("#A1", response).build()
        val current = BattleBuilder("#A1", response).build()

        // then
        assertThat(full.battleKey).isEqualTo(current.battleKey)
        assertThat(full.battleAt).isEqualTo(current.battleAt)
        assertThat(full.eventBrawlStarsId).isEqualTo(current.event?.brawlStarsId)
        assertThat(full.eventModeBrawlStarsId).isEqualTo(current.event?.modeBrawlStarsId)
        assertThat(full.eventMode).isEqualTo(current.event?.modeBrawlStarsName)
        assertThat(full.eventMap).isEqualTo(current.event?.map)
        assertThat(full.mode).isEqualTo(current.mode)
        assertThat(full.type).isEqualTo(current.type)
        assertThat(full.result).isEqualTo(current.result)
        assertThat(full.battleRank).isEqualTo(current.battleRank)
        assertThat(full.duration).isEqualTo(current.duration)
        assertThat(full.trophyChange).isEqualTo(current.trophyChange)
        assertThat(full.starPlayerBrawlStarsTag).isEqualTo(current.starPlayerBrawlStarsTag)
        assertThat(full.playerBrawlStarsTag).isEqualTo(current.playerBrawlStarsTag)
        assertThat(full.hasBrawlerList).isEqualTo(current.brawlersExpanded)

        val currentRows =
            current.teams.flatMapIndexed { teamIdx, team ->
                team.mapIndexed { playerIdx, player ->
                    tuple(
                        teamIdx,
                        playerIdx,
                        player.brawlStarsTag,
                        player.name,
                        player.brawler.brawlStarsId,
                        player.brawler.name,
                        player.brawler.power,
                        player.brawler.trophies,
                        player.brawler.trophyChange,
                        player.stats?.let {
                            CollectionFullBattleTeamPlayerStats(
                                kills = it.kills,
                                deaths = it.deaths,
                                damageDealt = it.damageDealt,
                                healing = it.healing,
                                damageTaken = it.damageTaken,
                                modeStatType = it.modeStat?.type,
                                modeStatValue = it.modeStat?.value,
                            )
                        },
                        player.bannedBrawler?.let { CollectionFullBattleBannedBrawler(it.brawlStarsId, it.name) },
                    )
                }
            }
        assertThat(full.teamPlayers)
            .extracting(
                "teamIdx",
                "playerIdx",
                "brawlStarsTag",
                "name",
                "brawlerBrawlStarsId",
                "brawlerName",
                "brawlerPower",
                "brawlerTrophies",
                "brawlerTrophyChange",
                "stats",
                "bannedBrawler",
            ).containsExactlyElementsOf(currentRows)
    }

    @Test
    fun `순위형의 전투 키는 통계 원본이 2026-12-10 부터 쓰는 키와 같다`() {
        // given
        val startAt = CollectionEventModeType.RANK_LOBBY_START_DATE.atStartOfDay(KOREA_ZONE).toOffsetDateTime()
        val responses = listOf(trioShowdownResponse(startAt), trioShowdownResponse(startAt.plusDays(1)))

        // expect
        assertThat(responses).allSatisfy { response ->
            val current = BattleBuilder("#T2P1", response).build()
            assertThat(current.battleAt.toKoreaLocalDate()).isAfterOrEqualTo(CollectionEventModeType.RANK_LOBBY_START_DATE)
            // CollectionBattleAggregateApplier 의 로비 키와 같은 식(모든 팀의 태그)
            val lobbyKey = BattleKeyEmbedded.create(current.battleAt, current.teams.flatten().map { it.brawlStarsTag }).value

            assertThat(CollectionFullBattleBuilder("#T2P1", response).build().battleKey).isEqualTo(lobbyKey)
        }
    }

    private fun duelResponse() =
        resultResponse(
            teams =
                listOf(
                    listOf(listPlayer("#D1", listOf(brawler(11), brawler(12), brawler(13)))),
                    listOf(listPlayer("#D2", listOf(brawler(21), brawler(22), brawler(23)))),
                ),
            mode = "duels",
            modeId = 24,
        )

    private fun trioShowdownResponse(time: OffsetDateTime = battleTime) =
        rankResponse(
            teams = (0 until 4).map { team -> (0 until 3).map { member -> player("#T${team}P$member", team * 3L + member + 1) } },
            players = null,
            rank = 2,
            time = time,
        )

    private fun resultResponse(
        teams: List<List<BattleResultPlayerResponse>>?,
        players: List<BattleResultPlayerResponse>? = null,
        trophyChange: Int? = 8,
        starPlayer: BattleResultPlayerResponse? = null,
        level: BattleResultLevelResponse? = null,
        mode: String = "knockout",
        modeId: Int = 20,
    ) = response(
        event = EventResponse(id = 15000001L, mode = mode, modeId = modeId, map = "Test Map"),
        battle =
            BattleResultResponse(
                mode = mode,
                type = "ranked",
                result = "victory",
                duration = 117,
                rank = null,
                trophyChange = trophyChange,
                starPlayer = starPlayer,
                teams = teams,
                players = players,
                level = level,
            ),
    )

    private fun rankResponse(
        teams: List<List<BattleResultPlayerResponse>>?,
        players: List<BattleResultPlayerResponse>?,
        rank: Int,
        time: OffsetDateTime = battleTime,
    ) = response(
        event = EventResponse(id = 15000002L, mode = "soloShowdown", modeId = 6, map = "Test Showdown"),
        battle =
            BattleResultResponse(
                mode = "soloShowdown",
                type = "ranked",
                result = null,
                duration = null,
                rank = rank,
                trophyChange = 4,
                starPlayer = null,
                teams = teams,
                players = players,
            ),
        time = time,
    )

    private fun response(
        event: EventResponse,
        battle: BattleResultResponse,
        time: OffsetDateTime = battleTime,
    ) = BattleResponse(battleTime = time, event = event, battle = battle)

    private fun player(
        tag: String,
        brawlerId: Long,
        trophyChange: Int? = 8,
        stats: BattleResultPlayerStatsResponse? = null,
        bannedBrawler: BattleResultBannedBrawlerResponse? = null,
        brawlerName: String? = "BRAWLER$brawlerId",
    ) = BattleResultPlayerResponse(
        tag = tag,
        name = "Name$tag",
        brawler = brawler(id = brawlerId, trophyChange = trophyChange, name = brawlerName),
        brawlers = null,
        stats = stats,
        bannedBrawler = bannedBrawler,
    )

    private fun listPlayer(
        tag: String,
        brawlers: List<BattleResultBrawlerResponse>?,
        stats: BattleResultPlayerStatsResponse? = null,
        bannedBrawler: BattleResultBannedBrawlerResponse? = null,
    ) = BattleResultPlayerResponse(
        tag = tag,
        name = "Name$tag",
        brawler = null,
        brawlers = brawlers,
        stats = stats,
        bannedBrawler = bannedBrawler,
    )

    private fun brawler(
        id: Long,
        trophyChange: Int? = 8,
        name: String? = "BRAWLER$id",
    ) = BattleResultBrawlerResponse(id = id, name = name, power = 11, trophies = 1000 + id.toInt(), trophyChange = trophyChange)

    private fun stats(modeStat: BattleResultPlayerModeStatResponse? = null) =
        BattleResultPlayerStatsResponse(
            kills = 5,
            deaths = 2,
            damageDealt = 3000,
            healing = 400,
            damageTaken = 2500,
            modeStat = modeStat,
        )
}
