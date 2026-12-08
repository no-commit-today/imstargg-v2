package com.imstargg.worker.brawlstars.implement

import com.imstargg.client.brawlstars.response.BattleResponse
import com.imstargg.client.brawlstars.response.BattleResultBannedBrawlerResponse
import com.imstargg.client.brawlstars.response.BattleResultBrawlerResponse
import com.imstargg.client.brawlstars.response.BattleResultPlayerModeStatResponse
import com.imstargg.client.brawlstars.response.BattleResultPlayerResponse
import com.imstargg.client.brawlstars.response.BattleResultPlayerStatsResponse
import com.imstargg.client.brawlstars.response.BattleResultResponse
import com.imstargg.client.brawlstars.response.EventResponse
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.infrastructure.db.core.brawlstars.collection.BattleKeyEmbedded
import com.imstargg.support.datetime.KOREA_ZONE
import com.imstargg.worker.brawlstars.domain.Battle
import com.imstargg.worker.brawlstars.domain.BattleEvent
import com.imstargg.worker.brawlstars.domain.BattleTeamPlayer
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.ZonedDateTime

class BattleBuilderTest {
    private data class BattleEvent(
        val brawlStarsId: Long,
        val mode: String,
        val modeId: Int,
        val map: String,
    ) {
        companion object {
            val KNOCKOUT = BattleEvent(10000001L, "knockout", 1, "Flaring Phoenix")
            val SOLO_SHOWDOWN = BattleEvent(10000002L, "soloShowdown", 2, "Flying Fantasies")
            val DUO_SHOWDOWN = BattleEvent(10000003L, "duoShowdown", 3, "Flying Fantasies")
            val KNOCKOUT_5V5 = BattleEvent(10000004L, "knockout5V5", 4, "Sizzling Chambers")
            val DUEL = BattleEvent(10000005L, "duel", 5, "Duel Arena")
        }
    }

    private data class Brawler(
        val brawlStarsId: Long,
        val name: String,
    ) {
        companion object {
            val JUJU = Brawler(10000001L, "Juju")
            val TICK = Brawler(10000002L, "Tick")
            val BUSTER = Brawler(10000003L, "Buster")
            val SPROUT = Brawler(10000004L, "Sprout")
            val MOE = Brawler(10000005L, "Moe")
            val SQUEAK = Brawler(10000006L, "Squeak")
            val GALE = Brawler(10000007L, "Gale")
            val GENE = Brawler(10000008L, "Gene")
            val BULL = Brawler(10000009L, "Bull")
            val BYRON = Brawler(10000010L, "Byron")
            val SHADE = Brawler(10000011L, "Shade")
            val COLT = Brawler(10000012L, "Colt")
            val ANGELO = Brawler(10000013L, "Angelo")
            val PAM = Brawler(10000014L, "Pam")
            val LILY = Brawler(10000015L, "Lily")
            val EDGAR = Brawler(10000016L, "Edgar")
            val GUS = Brawler(10000017L, "Gus")
            val LOLA = Brawler(10000018L, "Lola")
            val PENNY = Brawler(10000019L, "Penny")
            val DOUG = Brawler(10000020L, "Doug")
            val POCO = Brawler(10000021L, "Poco")
            val WILLOW = Brawler(10000022L, "Willow")
            val GROM = Brawler(10000023L, "Grom")
            val EIGHT_BIT = Brawler(10000024L, "8-BIT")
            val ROSA = Brawler(10000025L, "Rosa")
        }
    }

    private val battleTime: OffsetDateTime =
        ZonedDateTime
            .of(
                LocalDateTime.of(2024, 11, 29, 11, 0, 0),
                ZoneId.systemDefault(),
            ).toOffsetDateTime()

    private val playerBrawlStarsTag = "#TESTPLAYER"

    private fun createBrawlerResponse(
        brawler: Brawler,
        power: Int = 11,
        trophies: Int = 500,
        trophyChange: Int? = null,
    ) = BattleResultBrawlerResponse(
        id = brawler.brawlStarsId,
        name = brawler.name,
        power = power,
        trophies = trophies,
        trophyChange = trophyChange,
    )

    private fun createPlayerResponse(
        tag: String,
        name: String,
        brawler: BattleResultBrawlerResponse?,
        brawlers: List<BattleResultBrawlerResponse>? = null,
        stats: BattleResultPlayerStatsResponse? = null,
        bannedBrawler: BattleResultBannedBrawlerResponse? = null,
    ) = BattleResultPlayerResponse(
        tag = tag,
        name = name,
        brawler = brawler,
        brawlers = brawlers,
        stats = stats,
        bannedBrawler = bannedBrawler,
    )

    private fun buildSinglePlayer(player: BattleResultPlayerResponse): List<BattleTeamPlayer> =
        BattleBuilder(
            playerBrawlStarsTag,
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.KNOCKOUT),
                battle =
                    BattleResultResponse(
                        mode = "knockout",
                        type = "ranked",
                        result = "victory",
                        duration = 100,
                        rank = null,
                        trophyChange = null,
                        starPlayer = null,
                        teams = listOf(listOf(player)),
                        players = null,
                    ),
            ),
        ).build().teams.single()

    private fun createEventResponse(event: BattleEvent) =
        EventResponse(
            id = event.brawlStarsId,
            mode = event.mode,
            modeId = event.modeId,
            map = event.map,
        )

    @Test
    fun `팀_전투에서_Battle을_생성한다`() {
        // given
        val battleResponse =
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.KNOCKOUT),
                battle =
                    BattleResultResponse(
                        mode = "knockout",
                        type = "soloRanked",
                        result = "victory",
                        duration = 117,
                        rank = null,
                        trophyChange = null,
                        starPlayer = null,
                        teams =
                            listOf(
                                listOf(
                                    createPlayerResponse(
                                        "#player1",
                                        "player1",
                                        createBrawlerResponse(Brawler.JUJU),
                                    ),
                                    createPlayerResponse(
                                        "#player2",
                                        "player2",
                                        createBrawlerResponse(Brawler.TICK),
                                    ),
                                    createPlayerResponse(
                                        "#player3",
                                        "player3",
                                        createBrawlerResponse(Brawler.BUSTER),
                                    ),
                                ),
                                listOf(
                                    createPlayerResponse(
                                        "#player4",
                                        "player4",
                                        createBrawlerResponse(Brawler.SPROUT),
                                    ),
                                    createPlayerResponse(
                                        "#player5",
                                        "player5",
                                        createBrawlerResponse(Brawler.MOE),
                                    ),
                                    createPlayerResponse(
                                        "#player6",
                                        "player6",
                                        createBrawlerResponse(Brawler.SQUEAK),
                                    ),
                                ),
                            ),
                        players = null,
                    ),
            )

        // when
        val sut = BattleBuilder(playerBrawlStarsTag, battleResponse)
        val result = sut.build()

        // then
        assertBattle(result, battleResponse)
        assertBattleTeams(result.teams, battleResponse.battle.teams!!)
        assertThat(result.brawlersExpanded).isFalse()
    }

    @Test
    fun `듀오_쇼다운에서_Battle을_생성한다`() {
        // given
        val battleResponse =
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.DUO_SHOWDOWN),
                battle =
                    BattleResultResponse(
                        mode = "duoShowdown",
                        type = "ranked",
                        result = "victory",
                        duration = 117,
                        rank = 2,
                        trophyChange = 8,
                        starPlayer = null,
                        teams =
                            listOf(
                                listOf(
                                    createPlayerResponse(
                                        playerBrawlStarsTag,
                                        "player1",
                                        createBrawlerResponse(Brawler.GALE, trophies = 476),
                                    ),
                                    createPlayerResponse(
                                        "#player2",
                                        "player2",
                                        createBrawlerResponse(Brawler.GENE, trophies = 619),
                                    ),
                                ),
                                listOf(
                                    createPlayerResponse(
                                        "#player3",
                                        "player3",
                                        createBrawlerResponse(Brawler.BULL, trophies = 606),
                                    ),
                                    createPlayerResponse(
                                        "#player4",
                                        "player4",
                                        createBrawlerResponse(Brawler.BYRON, trophies = 601),
                                    ),
                                ),
                                listOf(
                                    createPlayerResponse(
                                        "#player5",
                                        "player5",
                                        createBrawlerResponse(Brawler.SHADE, trophies = 640),
                                    ),
                                    createPlayerResponse(
                                        "#player6",
                                        "player6",
                                        createBrawlerResponse(Brawler.COLT, trophies = 602),
                                    ),
                                ),
                            ),
                        players = null,
                    ),
            )

        // when
        val sut = BattleBuilder(playerBrawlStarsTag, battleResponse)
        val result = sut.build()

        // then
        assertBattle(result, battleResponse)
        assertBattleTeams(result.teams, battleResponse.battle.teams!!)
    }

    @Test
    fun `녹아웃_5대5에서_Battle을_생성한다`() {
        // given
        val starPlayerResponse =
            createPlayerResponse(
                "#player1",
                "player1",
                createBrawlerResponse(Brawler.JUJU, power = 11, trophies = 93),
            )
        val battleResponse =
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.KNOCKOUT_5V5),
                battle =
                    BattleResultResponse(
                        mode = "knockout",
                        type = "ranked",
                        result = "victory",
                        duration = 144,
                        rank = null,
                        trophyChange = 12,
                        starPlayer = starPlayerResponse,
                        teams =
                            listOf(
                                listOf(
                                    createPlayerResponse(
                                        "#player1",
                                        "player1",
                                        createBrawlerResponse(Brawler.JUJU, trophies = 93),
                                    ),
                                    createPlayerResponse(
                                        "#player2",
                                        "player2",
                                        createBrawlerResponse(Brawler.LOLA, power = 1, trophies = 17),
                                    ),
                                    createPlayerResponse(
                                        "#player3",
                                        "player3",
                                        createBrawlerResponse(Brawler.PENNY, power = 4, trophies = 96),
                                    ),
                                    createPlayerResponse(
                                        "#player4",
                                        "player4",
                                        createBrawlerResponse(Brawler.DOUG, power = 4, trophies = 0),
                                    ),
                                    createPlayerResponse(
                                        "#player5",
                                        "player5",
                                        createBrawlerResponse(Brawler.POCO, power = 1, trophies = 17),
                                    ),
                                ),
                                listOf(
                                    createPlayerResponse(
                                        "#player6",
                                        "player6",
                                        createBrawlerResponse(Brawler.BULL, power = 4, trophies = 56),
                                    ),
                                    createPlayerResponse(
                                        "#player7",
                                        "player7",
                                        createBrawlerResponse(Brawler.WILLOW, power = 3, trophies = 56),
                                    ),
                                    createPlayerResponse(
                                        "#player8",
                                        "player8",
                                        createBrawlerResponse(Brawler.GROM, power = 5, trophies = 56),
                                    ),
                                    createPlayerResponse(
                                        "#player9",
                                        "player9",
                                        createBrawlerResponse(Brawler.EIGHT_BIT, power = 4, trophies = 48),
                                    ),
                                    createPlayerResponse(
                                        "#player10",
                                        "player10",
                                        createBrawlerResponse(Brawler.ROSA, power = 3, trophies = 48),
                                    ),
                                ),
                            ),
                        players = null,
                    ),
            )

        // when
        val sut = BattleBuilder(playerBrawlStarsTag, battleResponse)
        val result = sut.build()

        // then
        assertBattle(result, battleResponse)
        assertThat(result.starPlayerBrawlStarsTag).isEqualTo("#player1")
        assertBattleTeams(result.teams, battleResponse.battle.teams!!)
    }

    @Test
    fun `솔로_쇼다운에서_Battle을_생성한다`() {
        // given
        val battleResponse =
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.SOLO_SHOWDOWN),
                battle =
                    BattleResultResponse(
                        mode = "soloShowdown",
                        type = "ranked",
                        result = "victory",
                        duration = 117,
                        rank = 1,
                        trophyChange = 11,
                        starPlayer = null,
                        teams = null,
                        players =
                            listOf(
                                createPlayerResponse(
                                    playerBrawlStarsTag,
                                    "player1",
                                    createBrawlerResponse(Brawler.GALE, trophies = 476),
                                ),
                                createPlayerResponse(
                                    "#player2",
                                    "player2",
                                    createBrawlerResponse(Brawler.GENE, trophies = 619),
                                ),
                                createPlayerResponse(
                                    "#player3",
                                    "player3",
                                    createBrawlerResponse(Brawler.BULL, trophies = 606),
                                ),
                                createPlayerResponse(
                                    "#player4",
                                    "player4",
                                    createBrawlerResponse(Brawler.BYRON, trophies = 601),
                                ),
                                createPlayerResponse(
                                    "#player5",
                                    "player5",
                                    createBrawlerResponse(Brawler.SHADE, trophies = 640),
                                ),
                                createPlayerResponse(
                                    "#player6",
                                    "player6",
                                    createBrawlerResponse(Brawler.COLT, trophies = 602),
                                ),
                                createPlayerResponse(
                                    "#player7",
                                    "player7",
                                    createBrawlerResponse(Brawler.ANGELO, trophies = 609),
                                ),
                                createPlayerResponse(
                                    "#player8",
                                    "player8",
                                    createBrawlerResponse(Brawler.PAM, trophies = 621),
                                ),
                                createPlayerResponse(
                                    "#player9",
                                    "player9",
                                    createBrawlerResponse(Brawler.LILY, trophies = 606),
                                ),
                                createPlayerResponse(
                                    "#player10",
                                    "player10",
                                    createBrawlerResponse(Brawler.EDGAR, trophies = 623),
                                ),
                            ),
                    ),
            )

        // when
        val sut = BattleBuilder(playerBrawlStarsTag, battleResponse)
        val result = sut.build()

        // then
        assertBattle(result, battleResponse)
        assertBattlePlayers(result.teams, battleResponse.battle.players!!)
        assertThat(result.brawlersExpanded).isFalse()
    }

    @Test
    fun `듀얼에서_복수_브롤러로_Battle을_생성한다`() {
        // given
        val battleResponse =
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.DUEL),
                battle =
                    BattleResultResponse(
                        mode = "duel",
                        type = "ranked",
                        result = "victory",
                        duration = 117,
                        rank = null,
                        trophyChange = 11,
                        starPlayer = null,
                        teams = null,
                        players =
                            listOf(
                                createPlayerResponse(
                                    playerBrawlStarsTag,
                                    "player1",
                                    brawler = null,
                                    brawlers =
                                        listOf(
                                            createBrawlerResponse(Brawler.JUJU, trophies = 89, trophyChange = 4),
                                            createBrawlerResponse(Brawler.LILY, trophies = 581, trophyChange = 4),
                                            createBrawlerResponse(Brawler.GUS, trophies = 458, trophyChange = 4),
                                        ),
                                ),
                                createPlayerResponse(
                                    "#player2",
                                    "player2",
                                    brawler = null,
                                    brawlers =
                                        listOf(
                                            createBrawlerResponse(Brawler.COLT, trophies = 586, trophyChange = 0),
                                            createBrawlerResponse(Brawler.EIGHT_BIT, trophies = 590, trophyChange = 0),
                                            createBrawlerResponse(Brawler.BULL, trophies = 587, trophyChange = 0),
                                        ),
                                ),
                            ),
                    ),
            )

        // when
        val sut = BattleBuilder(playerBrawlStarsTag, battleResponse)
        val result = sut.build()

        // then
        assertBattle(result, battleResponse)
        assertBattlePlayers(result.teams, battleResponse.battle.players!!)
        assertThat(result.brawlersExpanded).isTrue()
    }

    @Test
    fun `mode가_null인_경우_Battle을_생성한다`() {
        // given
        val battleResponse =
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.KNOCKOUT),
                battle =
                    BattleResultResponse(
                        mode = null,
                        type = "soloRanked",
                        result = "victory",
                        duration = 117,
                        rank = null,
                        trophyChange = null,
                        starPlayer = null,
                        teams =
                            listOf(
                                listOf(
                                    createPlayerResponse(
                                        "#player1",
                                        "player1",
                                        createBrawlerResponse(Brawler.JUJU),
                                    ),
                                    createPlayerResponse(
                                        "#player2",
                                        "player2",
                                        createBrawlerResponse(Brawler.TICK),
                                    ),
                                    createPlayerResponse(
                                        "#player3",
                                        "player3",
                                        createBrawlerResponse(Brawler.BUSTER),
                                    ),
                                ),
                                listOf(
                                    createPlayerResponse(
                                        "#player4",
                                        "player4",
                                        createBrawlerResponse(Brawler.SPROUT),
                                    ),
                                    createPlayerResponse(
                                        "#player5",
                                        "player5",
                                        createBrawlerResponse(Brawler.MOE),
                                    ),
                                    createPlayerResponse(
                                        "#player6",
                                        "player6",
                                        createBrawlerResponse(Brawler.SQUEAK),
                                    ),
                                ),
                            ),
                        players = null,
                    ),
            )

        // when
        val sut = BattleBuilder(playerBrawlStarsTag, battleResponse)
        val result = sut.build()

        // then
        assertThat(result.mode).isNull()
        assertBattle(result, battleResponse)
    }

    @Test
    fun `브롤러_이름이_null이어도_Battle을_생성한다`() {
        // given
        val hiddenBrawler =
            BattleResultBrawlerResponse(
                id = 16000088L,
                name = null,
                power = 11,
                trophies = 500,
                trophyChange = null,
            )
        val battleResponse =
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.KNOCKOUT),
                battle =
                    BattleResultResponse(
                        mode = "knockout",
                        type = "soloRanked",
                        result = "victory",
                        duration = 117,
                        rank = null,
                        trophyChange = null,
                        starPlayer = null,
                        teams =
                            listOf(
                                listOf(
                                    createPlayerResponse("#player1", "player1", hiddenBrawler),
                                    createPlayerResponse("#player2", "player2", createBrawlerResponse(Brawler.TICK)),
                                    createPlayerResponse("#player3", "player3", createBrawlerResponse(Brawler.BUSTER)),
                                ),
                                listOf(
                                    createPlayerResponse("#player4", "player4", createBrawlerResponse(Brawler.SPROUT)),
                                    createPlayerResponse("#player5", "player5", createBrawlerResponse(Brawler.MOE)),
                                    createPlayerResponse("#player6", "player6", createBrawlerResponse(Brawler.SQUEAK)),
                                ),
                            ),
                        players = null,
                    ),
            )

        // when
        val sut = BattleBuilder(playerBrawlStarsTag, battleResponse)
        val actual = sut.build()

        // then
        assertThat(actual.teams[0][0].brawler.name).isNull()
        assertThat(actual.teams[0][0].brawler.brawlStarsId).isEqualTo(16000088L)
        assertThat(actual.teams[0][1].brawler.name).isEqualTo("Tick")
    }

    @Test
    fun `플레이어_정보가_없으면_예외를_발생시킨다`() {
        // given
        val battleResponse =
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.KNOCKOUT),
                battle =
                    BattleResultResponse(
                        mode = "knockout",
                        type = "soloRanked",
                        result = "victory",
                        duration = 117,
                        rank = null,
                        trophyChange = null,
                        starPlayer = null,
                        teams = null,
                        players = null,
                    ),
            )

        // when
        val sut = BattleBuilder(playerBrawlStarsTag, battleResponse)
        val exception = catchThrowableOfType(IllegalArgumentException::class.java) { sut.build() }

        // then
        assertThat(exception).isNotNull()
        assertThat(exception.message).contains("플레이어 정보가 없습니다")
    }

    @Test
    fun `브롤러_정보가_없으면_예외를_발생시킨다`() {
        // given
        val battleResponse =
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.KNOCKOUT),
                battle =
                    BattleResultResponse(
                        mode = "knockout",
                        type = "soloRanked",
                        result = "victory",
                        duration = 117,
                        rank = null,
                        trophyChange = null,
                        starPlayer = null,
                        teams =
                            listOf(
                                listOf(
                                    createPlayerResponse(
                                        "#player1",
                                        "player1",
                                        brawler = null,
                                        brawlers = null,
                                    ),
                                ),
                            ),
                        players = null,
                    ),
            )

        // when
        val sut = BattleBuilder(playerBrawlStarsTag, battleResponse)
        val exception = catchThrowableOfType(IllegalArgumentException::class.java) { sut.build() }

        // then
        assertThat(exception).isNotNull()
        assertThat(exception.message).contains("브롤러 정보가 없습니다")
    }

    @Test
    fun `rank 응답은 자기 팀 태그만으로 키를 생성한다`() {
        // given
        val collectedPlayerTag = "#A"
        val battleResponse =
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.DUO_SHOWDOWN),
                battle =
                    BattleResultResponse(
                        mode = "duoShowdown",
                        type = "ranked",
                        result = null,
                        duration = 117,
                        rank = 2,
                        trophyChange = 8,
                        starPlayer = null,
                        teams =
                            listOf(
                                listOf(
                                    createPlayerResponse(collectedPlayerTag, "a", createBrawlerResponse(Brawler.GALE)),
                                    createPlayerResponse("#B", "b", createBrawlerResponse(Brawler.GENE)),
                                ),
                                listOf(
                                    createPlayerResponse("#C", "c", createBrawlerResponse(Brawler.BULL)),
                                    createPlayerResponse("#D", "d", createBrawlerResponse(Brawler.BYRON)),
                                ),
                                listOf(
                                    createPlayerResponse("#E", "e", createBrawlerResponse(Brawler.SHADE)),
                                    createPlayerResponse("#F", "f", createBrawlerResponse(Brawler.COLT)),
                                ),
                            ),
                        players = null,
                    ),
            )

        // when
        val sut = BattleBuilder(collectedPlayerTag, battleResponse)
        val result = sut.build()

        // then
        val expected = BattleKeyEmbedded.create(battleTime.toInstant(), listOf(collectedPlayerTag, "#B")).value
        assertThat(result.battleKey).isEqualTo(expected)
    }

    @Test
    fun `rank 응답은 시작일 이후에도 자기 팀 태그만으로 키를 생성한다`() {
        // given
        val startBattleTime = CollectionEventModeType.RANK_LOBBY_START_DATE.atStartOfDay(KOREA_ZONE).toOffsetDateTime()
        val collectedPlayerTag = "#A"
        val battleResponse =
            BattleResponse(
                battleTime = startBattleTime,
                event = createEventResponse(BattleEvent.DUO_SHOWDOWN),
                battle =
                    BattleResultResponse(
                        mode = "duoShowdown",
                        type = "ranked",
                        result = null,
                        duration = 117,
                        rank = 2,
                        trophyChange = 8,
                        starPlayer = null,
                        teams =
                            listOf(
                                listOf(
                                    createPlayerResponse(collectedPlayerTag, "a", createBrawlerResponse(Brawler.GALE)),
                                    createPlayerResponse("#B", "b", createBrawlerResponse(Brawler.GENE)),
                                ),
                                listOf(
                                    createPlayerResponse("#C", "c", createBrawlerResponse(Brawler.BULL)),
                                    createPlayerResponse("#D", "d", createBrawlerResponse(Brawler.BYRON)),
                                ),
                                listOf(
                                    createPlayerResponse("#E", "e", createBrawlerResponse(Brawler.SHADE)),
                                    createPlayerResponse("#F", "f", createBrawlerResponse(Brawler.COLT)),
                                ),
                            ),
                        players = null,
                    ),
            )

        // when
        val sut = BattleBuilder(collectedPlayerTag, battleResponse)
        val result = sut.build()

        // then
        val expected = BattleKeyEmbedded.create(startBattleTime.toInstant(), listOf(collectedPlayerTag, "#B")).value
        assertThat(result.battleKey).isEqualTo(expected)
    }

    @Test
    fun `result 응답은 전체 플레이어 태그로 키를 생성한다`() {
        // given
        val collectedPlayerTag = "#A"
        val battleResponse =
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.KNOCKOUT),
                battle =
                    BattleResultResponse(
                        mode = "knockout",
                        type = "soloRanked",
                        result = "victory",
                        duration = 117,
                        rank = null,
                        trophyChange = null,
                        starPlayer = null,
                        teams =
                            listOf(
                                listOf(
                                    createPlayerResponse(collectedPlayerTag, "a", createBrawlerResponse(Brawler.JUJU)),
                                    createPlayerResponse("#B", "b", createBrawlerResponse(Brawler.TICK)),
                                    createPlayerResponse("#C", "c", createBrawlerResponse(Brawler.BUSTER)),
                                ),
                                listOf(
                                    createPlayerResponse("#D", "d", createBrawlerResponse(Brawler.SPROUT)),
                                    createPlayerResponse("#E", "e", createBrawlerResponse(Brawler.MOE)),
                                    createPlayerResponse("#F", "f", createBrawlerResponse(Brawler.SQUEAK)),
                                ),
                            ),
                        players = null,
                    ),
            )

        // when
        val sut = BattleBuilder(collectedPlayerTag, battleResponse)
        val result = sut.build()

        // then
        val expected =
            BattleKeyEmbedded.create(battleTime.toInstant(), listOf("#A", "#B", "#C", "#D", "#E", "#F")).value
        assertThat(result.battleKey).isEqualTo(expected)
    }

    @Test
    fun `rank 응답에서 수집 대상 플레이어가 팀에 없으면 예외`() {
        // given
        val battleResponse =
            BattleResponse(
                battleTime = battleTime,
                event = createEventResponse(BattleEvent.DUO_SHOWDOWN),
                battle =
                    BattleResultResponse(
                        mode = "duoShowdown",
                        type = "ranked",
                        result = null,
                        duration = 117,
                        rank = 2,
                        trophyChange = 8,
                        starPlayer = null,
                        teams =
                            listOf(
                                listOf(
                                    createPlayerResponse("#B", "b", createBrawlerResponse(Brawler.GALE)),
                                    createPlayerResponse("#C", "c", createBrawlerResponse(Brawler.GENE)),
                                ),
                                listOf(
                                    createPlayerResponse("#D", "d", createBrawlerResponse(Brawler.BULL)),
                                    createPlayerResponse("#E", "e", createBrawlerResponse(Brawler.BYRON)),
                                ),
                            ),
                        players = null,
                    ),
            )

        // when
        val sut = BattleBuilder("#UNKNOWN", battleResponse)
        val exception = catchThrowableOfType(IllegalArgumentException::class.java) { sut.build() }

        // then
        assertThat(exception).isNotNull()
        assertThat(exception.message).contains("수집 대상 플레이어가 팀에 포함되지 않았습니다")
    }

    @Test
    fun `팀원의 stats 와 밴된 브롤러를 그대로 옮긴다`() {
        val player =
            createPlayerResponse(
                playerBrawlStarsTag,
                "player1",
                createBrawlerResponse(Brawler.JUJU),
                stats = BattleResultPlayerStatsResponse(3, 2, 25438, 1200, 18021, BattleResultPlayerModeStatResponse("goals", 1)),
                bannedBrawler = BattleResultBannedBrawlerResponse(16000022L, "TICK"),
            )

        val result = buildSinglePlayer(player).single()

        val stats = result.stats!!
        val modeStat = stats.modeStat!!
        val bannedBrawler = result.bannedBrawler!!
        assertThat(stats.kills).isEqualTo(3)
        assertThat(stats.deaths).isEqualTo(2)
        assertThat(stats.damageDealt).isEqualTo(25438)
        assertThat(stats.healing).isEqualTo(1200)
        assertThat(stats.damageTaken).isEqualTo(18021)
        assertThat(modeStat.type).isEqualTo("goals")
        assertThat(modeStat.value).isEqualTo(1)
        assertThat(bannedBrawler.brawlStarsId).isEqualTo(16000022L)
        assertThat(bannedBrawler.name).isEqualTo("TICK")
    }

    @Test
    fun `stats 와 밴된 브롤러가 없으면 둘 다 null 이다`() {
        val player = createPlayerResponse(playerBrawlStarsTag, "player1", createBrawlerResponse(Brawler.JUJU))

        val result = buildSinglePlayer(player).single()

        assertThat(result.stats).isNull()
        assertThat(result.bannedBrawler).isNull()
    }

    @Test
    fun `stats 는 있고 modeStat 이 없으면 stats 의 modeStat 이 null 이다`() {
        val player =
            createPlayerResponse(
                playerBrawlStarsTag,
                "player1",
                createBrawlerResponse(Brawler.JUJU),
                stats = BattleResultPlayerStatsResponse(kills = 1, modeStat = null),
            )

        val result = buildSinglePlayer(player).single()

        val stats = result.stats!!
        assertThat(stats.kills).isEqualTo(1)
        assertThat(stats.modeStat).isNull()
        assertThat(result.bannedBrawler).isNull()
    }

    @Test
    fun `밴된 브롤러의 이름이 null 이면 빈 문자열이다`() {
        val player =
            createPlayerResponse(
                playerBrawlStarsTag,
                "player1",
                createBrawlerResponse(Brawler.JUJU),
                bannedBrawler = BattleResultBannedBrawlerResponse(id = 16000022L, name = null),
            )

        val result = buildSinglePlayer(player).single()

        val bannedBrawler = result.bannedBrawler!!
        assertThat(bannedBrawler.brawlStarsId).isEqualTo(16000022L)
        assertThat(bannedBrawler.name).isEmpty()
    }

    @Test
    fun `id 가 없는 밴된 브롤러는 없는 것으로 본다`() {
        val player =
            createPlayerResponse(
                playerBrawlStarsTag,
                "player1",
                createBrawlerResponse(Brawler.JUJU),
                bannedBrawler = BattleResultBannedBrawlerResponse(),
            )

        val result = buildSinglePlayer(player).single()

        assertThat(result.bannedBrawler).isNull()
    }

    @Test
    fun `유형이 없는 모드 수치는 없는 것으로 본다`() {
        val player =
            createPlayerResponse(
                playerBrawlStarsTag,
                "player1",
                createBrawlerResponse(Brawler.JUJU),
                stats = BattleResultPlayerStatsResponse(kills = 1, modeStat = BattleResultPlayerModeStatResponse(type = null, value = 5)),
            )

        val result = buildSinglePlayer(player).single()

        val stats = result.stats!!
        assertThat(stats.kills).isEqualTo(1)
        assertThat(stats.modeStat).isNull()
    }

    @Test
    fun `밴된 브롤러만 있으면 stats 는 null 이다`() {
        val player =
            createPlayerResponse(
                playerBrawlStarsTag,
                "player1",
                createBrawlerResponse(Brawler.JUJU),
                bannedBrawler = BattleResultBannedBrawlerResponse(16000022L, "TICK"),
            )

        val result = buildSinglePlayer(player).single()

        assertThat(result.stats).isNull()
        assertThat(result.bannedBrawler!!.brawlStarsId).isEqualTo(16000022L)
    }

    @Test
    fun `브롤러를 여러 개 낸 플레이어는 모든 슬롯에 같은 stats 와 밴된 브롤러를 가진다`() {
        val player =
            createPlayerResponse(
                playerBrawlStarsTag,
                "player1",
                brawler = null,
                brawlers =
                    listOf(
                        createBrawlerResponse(Brawler.JUJU),
                        createBrawlerResponse(Brawler.LILY),
                        createBrawlerResponse(Brawler.GUS),
                    ),
                stats = BattleResultPlayerStatsResponse(kills = 2, modeStat = BattleResultPlayerModeStatResponse("goals", 1)),
                bannedBrawler = BattleResultBannedBrawlerResponse(16000022L, "TICK"),
            )

        val result = buildSinglePlayer(player)

        assertThat(result).hasSize(3)
        assertThat(result).allSatisfy {
            val stats = it.stats!!
            assertThat(stats.kills).isEqualTo(2)
            assertThat(stats.modeStat!!.type).isEqualTo("goals")
            assertThat(it.bannedBrawler!!.brawlStarsId).isEqualTo(16000022L)
        }
    }

    private fun assertBattle(
        actual: Battle,
        expected: BattleResponse,
    ) {
        assertThat(actual.battleAt).isEqualTo(expected.battleTime.toInstant())
        assertThat(actual.event).isNotNull
        assertThat(actual.event!!.brawlStarsId).isEqualTo(expected.event.id)
        assertThat(actual.event.modeBrawlStarsName).isEqualTo(expected.event.mode)
        assertThat(actual.event.modeBrawlStarsId).isEqualTo(expected.event.modeId.toLong())
        assertThat(actual.event.map).isEqualTo(expected.event.map)
        assertThat(actual.mode).isEqualTo(expected.battle.mode)
        assertThat(actual.type).isEqualTo(expected.battle.type)
        assertThat(actual.result).isEqualTo(expected.battle.result)
        assertThat(actual.duration).isEqualTo(expected.battle.duration)
        assertThat(actual.starPlayerBrawlStarsTag).isEqualTo(expected.battle.starPlayer?.tag)
        assertThat(actual.playerBrawlStarsTag).isEqualTo(playerBrawlStarsTag)
        assertThat(actual.battleRank).isEqualTo(expected.battle.rank)
        assertThat(actual.trophyChange).isEqualTo(expected.battle.trophyChange)
    }

    private fun assertBattleTeams(
        actuals: List<List<BattleTeamPlayer>>,
        expecteds: List<List<BattleResultPlayerResponse>>,
    ) {
        assertThat(actuals).hasSize(expecteds.size)
        for (teamIdx in expecteds.indices) {
            var expectedPlayerSize = 0
            for (playerIdx in expecteds[teamIdx].indices) {
                val playerResponse = expecteds[teamIdx][playerIdx]
                if (playerResponse.brawler != null) {
                    assertBattlePlayerWithABrawler(
                        actuals[teamIdx][expectedPlayerSize],
                        playerResponse,
                    )
                    expectedPlayerSize += 1
                } else {
                    val brawlers = playerResponse.brawlers!!
                    for (brawlerIdx in brawlers.indices) {
                        assertBattlePlayerWithBrawlers(
                            actuals[teamIdx][expectedPlayerSize + brawlerIdx],
                            playerResponse,
                            brawlerIdx,
                        )
                    }
                    expectedPlayerSize += brawlers.size
                }
            }
            assertThat(actuals[teamIdx]).hasSize(expectedPlayerSize)
        }
    }

    private fun assertBattlePlayers(
        actuals: List<List<BattleTeamPlayer>>,
        expecteds: List<BattleResultPlayerResponse>,
    ) {
        assertThat(actuals).hasSize(expecteds.size)
        for (idx in expecteds.indices) {
            val playerResponse = expecteds[idx]
            var actualBrawlerSize = 0
            if (playerResponse.brawler != null) {
                assertBattlePlayerWithABrawler(actuals[idx][0], playerResponse)
                actualBrawlerSize = 1
            } else {
                val brawlers = playerResponse.brawlers!!
                for (brawlerIdx in brawlers.indices) {
                    assertBattlePlayerWithBrawlers(actuals[idx][brawlerIdx], playerResponse, brawlerIdx)
                    actualBrawlerSize += 1
                }
            }
            assertThat(actuals[idx]).hasSize(actualBrawlerSize)
        }
    }

    private fun assertBattlePlayerWithABrawler(
        actual: BattleTeamPlayer,
        expected: BattleResultPlayerResponse,
    ) {
        val expectedBrawler = expected.brawler!!
        assertThat(actual.brawlStarsTag).isEqualTo(expected.tag)
        assertThat(actual.name).isEqualTo(expected.name)
        assertThat(actual.brawler.brawlStarsId).isEqualTo(expectedBrawler.id)
        assertThat(actual.brawler.name).isEqualTo(expectedBrawler.name)
        assertThat(actual.brawler.power).isEqualTo(expectedBrawler.power)
        assertThat(actual.brawler.trophies).isEqualTo(expectedBrawler.trophies)
        assertThat(actual.brawler.trophyChange).isEqualTo(expectedBrawler.trophyChange)
    }

    private fun assertBattlePlayerWithBrawlers(
        actual: BattleTeamPlayer,
        expected: BattleResultPlayerResponse,
        brawlerIdx: Int,
    ) {
        val expectedBrawlers = expected.brawlers!!
        assertThat(actual.brawlStarsTag).isEqualTo(expected.tag)
        assertThat(actual.name).isEqualTo(expected.name)
        assertThat(actual.brawler.brawlStarsId).isEqualTo(expectedBrawlers[brawlerIdx].id)
        assertThat(actual.brawler.name).isEqualTo(expectedBrawlers[brawlerIdx].name)
        assertThat(actual.brawler.power).isEqualTo(expectedBrawlers[brawlerIdx].power)
        assertThat(actual.brawler.trophies).isEqualTo(expectedBrawlers[brawlerIdx].trophies)
        assertThat(actual.brawler.trophyChange).isEqualTo(expectedBrawlers[brawlerIdx].trophyChange)
    }
}
