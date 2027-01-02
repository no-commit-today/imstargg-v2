package com.imstargg.client.brawlstars

import com.imstargg.client.brawlstars.response.BattleResultBannedBrawlerResponse
import com.imstargg.client.brawlstars.response.BattleResultPlayerModeStatResponse
import com.imstargg.client.brawlstars.response.BattleResultPlayerStatsResponse
import com.imstargg.client.brawlstars.response.BattleResultResponse
import com.imstargg.client.brawlstars.response.ClubResponse
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.core.io.ClassPathResource
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.test.web.client.MockRestServiceServer
import org.springframework.test.web.client.match.MockRestRequestMatchers.method
import org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo
import org.springframework.test.web.client.response.MockRestResponseCreators.withStatus
import org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException
import org.springframework.web.client.RestClient
import org.springframework.web.client.RestClientException
import org.springframework.web.client.RestClientResponseException
import org.springframework.web.client.support.RestClientAdapter
import org.springframework.web.service.invoker.HttpServiceProxyFactory
import java.time.OffsetDateTime
import java.time.ZoneOffset

class BrawlStarsClientTest {
    private val builder = RestClient.builder().baseUrl("http://localhost")
    private val server = MockRestServiceServer.bindTo(builder).build()
    private val sut =
        BrawlStarsClient(
            HttpServiceProxyFactory
                .builderFor(RestClientAdapter.create(builder.build()))
                .build()
                .createClient(BrawlStarsApi::class.java),
        )

    @AfterEach
    fun tearDown() {
        server.verify()
    }

    @Test
    fun `태그의 # 을 퍼센트 인코딩해 battlelog 를 GET 한다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1/players/%2388J8Q9RPV/battlelog"))
            .andExpect(method(HttpMethod.GET))
            .andRespond(withSuccess(ClassPathResource("brawlstars/battlelog.json"), MediaType.APPLICATION_JSON))

        // when
        val result = sut.getPlayerRecentBattles("#88J8Q9RPV")

        // then
        assertThat(result.items).hasSize(1)
    }

    @Test
    fun `battleTime 을 읽고 모르는 필드는 무시한다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1/players/%2388J8Q9RPV/battlelog"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/battlelog.json"), MediaType.APPLICATION_JSON))

        // when
        val result = sut.getPlayerRecentBattles("#88J8Q9RPV")

        // then
        assertThat(result.items.single().battleTime).isEqualTo(OffsetDateTime.of(2026, 11, 2, 1, 2, 3, 0, ZoneOffset.UTC))
    }

    @Test
    fun `플레이어 응답의 3vs3Victories·soloVictories·duoVictories·isQualifiedFromChampionshipChallenge 를 이름대로 읽는다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1/players/%2388J8Q9RPV"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/player.json"), MediaType.APPLICATION_JSON))

        // when
        val result = sut.getPlayerInformation("#88J8Q9RPV")

        // then
        assertThat(result.victories3vs3).isEqualTo(7000)
        assertThat(result.victoriesSolo).isEqualTo(800)
        assertThat(result.victoriesDuo).isEqualTo(900)
        assertThat(result.isQualifiedFromChampionshipChallenge).isTrue()
    }

    @Test
    fun `플레이어 응답의 명성·경쟁전 값을 읽는다`() {
        server
            .expect(requestTo("http://localhost/v1/players/%2388J8Q9RPV"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/player.json"), MediaType.APPLICATION_JSON))

        val result = sut.getPlayerInformation("#88J8Q9RPV")

        assertThat(result.fame).isEqualTo(147233)
        assertThat(result.fameTierName).isEqualTo("METEORIC FAME III")
        assertThat(result.rankedSeasonId).isEqualTo(50)
        assertThat(result.rankedRank).isEqualTo(11)
        assertThat(result.rankedRankName).isEqualTo("DIAMOND II")
        assertThat(result.rankedElo).isEqualTo(3754)
        assertThat(result.highestSeasonRankedRank).isEqualTo(11)
        assertThat(result.highestSeasonRankedRankName).isEqualTo("DIAMOND II")
        assertThat(result.highestSeasonRankedElo).isEqualTo(3754)
        assertThat(result.highestAllTimeRankedRank).isEqualTo(13)
        assertThat(result.highestAllTimeRankedRankName).isEqualTo("MYTHIC I")
        assertThat(result.highestAllTimeRankedElo).isEqualTo(4713)
    }

    @Test
    fun `브롤러에 연승과 스킨이 빠진 응답은 0 과 null 로 읽는다`() {
        server
            .expect(requestTo("http://localhost/v1/players/%2388J8Q9RPV"))
            .andRespond(
                withSuccess(
                    ClassPathResource("brawlstars/player-brawler-missing-fields.json"),
                    MediaType.APPLICATION_JSON,
                ),
            )

        val result = sut.getPlayerInformation("#88J8Q9RPV")

        val brawler = result.brawlers.single { it.id == 16000001L }
        assertThat(brawler.maxWinStreak).isZero()
        assertThat(brawler.currentWinStreak).isZero()
        assertThat(brawler.skin).isNull()
    }

    @Test
    fun `경쟁전 기록 없는 플레이어 응답은 랭크 이름 없이 읽는다`() {
        server
            .expect(requestTo("http://localhost/v1/players/%2388J8Q9RPV"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/player-no-ranked.json"), MediaType.APPLICATION_JSON))

        val result = sut.getPlayerInformation("#88J8Q9RPV")

        assertThat(result.fame).isZero()
        assertThat(result.rankedSeasonId).isZero()
        assertThat(result.rankedRank).isZero()
        assertThat(result.rankedElo).isZero()
        assertThat(result.highestSeasonRankedRank).isZero()
        assertThat(result.highestSeasonRankedElo).isZero()
        assertThat(result.highestAllTimeRankedRank).isZero()
        assertThat(result.highestAllTimeRankedElo).isZero()
        assertThat(result.fameTierName).isEqualTo("GLOBAL FAME I")
        assertThat(result.rankedRankName).isNull()
        assertThat(result.highestSeasonRankedRankName).isNull()
        assertThat(result.highestAllTimeRankedRankName).isNull()
    }

    @Test
    fun `새 필드가 없는 플레이어 응답은 기본값으로 읽는다`() {
        server
            .expect(requestTo("http://localhost/v1/players/%2388J8Q9RPV"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/player-name-color-null.json"), MediaType.APPLICATION_JSON))

        val result = sut.getPlayerInformation("#88J8Q9RPV")

        assertThat(result.fame).isZero()
        assertThat(result.rankedSeasonId).isZero()
        assertThat(result.rankedRank).isZero()
        assertThat(result.rankedElo).isZero()
        assertThat(result.highestSeasonRankedRank).isZero()
        assertThat(result.highestSeasonRankedElo).isZero()
        assertThat(result.highestAllTimeRankedRank).isZero()
        assertThat(result.highestAllTimeRankedElo).isZero()
        assertThat(result.fameTierName).isNull()
        assertThat(result.rankedRankName).isNull()
        assertThat(result.highestSeasonRankedRankName).isNull()
        assertThat(result.highestAllTimeRankedRankName).isNull()
    }

    @Test
    fun `클럽 응답의 isFamilyFriendly 를 읽는다`() {
        server
            .expect(requestTo("http://localhost/v1/clubs/%232U8CVLQQ9"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/club.json"), MediaType.APPLICATION_JSON))

        val result = sut.getClub("#2U8CVLQQ9")

        assertThat(result.isFamilyFriendly).isTrue()
    }

    @Test
    fun `isFamilyFriendly 가 없는 클럽 응답은 false 로 읽는다`() {
        server
            .expect(requestTo("http://localhost/v1/clubs/%232U8CVLQQ9"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/club-name-color-null.json"), MediaType.APPLICATION_JSON))

        val result = sut.getClub("#2U8CVLQQ9")

        assertThat(result.isFamilyFriendly).isFalse()
    }

    private fun getClubWithDescription(descriptionField: String): ClubResponse {
        server
            .expect(requestTo("http://localhost/v1/clubs/%232U8CVLQQ9"))
            .andRespond(
                withSuccess(
                    """
                    {
                      "tag": "#2U8CVLQQ9",
                      "name": "Club",
                      $descriptionField
                      "type": "open",
                      "badgeId": 8000000,
                      "requiredTrophies": 0,
                      "trophies": 300000,
                      "members": []
                    }
                    """.trimIndent(),
                    MediaType.APPLICATION_JSON,
                ),
            )
        return sut.getClub("#2U8CVLQQ9")
    }

    @Test
    fun `클럽 설명이 있으면 그대로 읽는다`() {
        val result = getClubWithDescription(""""description": "환영합니다",""")

        assertThat(result.description).isEqualTo("환영합니다")
    }

    @Test
    fun `클럽 설명이 없으면 빈 문자열로 읽는다`() {
        val result = getClubWithDescription("")

        assertThat(result.description).isEmpty()
    }

    @Test
    fun `클럽 설명이 null 이면 빈 문자열로 읽는다`() {
        val result = getClubWithDescription(""""description": null,""")

        assertThat(result.description).isEmpty()
    }

    @Test
    fun `브롤러 이름이 null 인 battlelog 를 디코딩한다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1/players/%23P1/battlelog"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/battlelog-hidden-brawler.json"), MediaType.APPLICATION_JSON))

        // when
        val result = sut.getPlayerRecentBattles("#P1")

        // then
        val battle = result.items.single().battle
        val teams = battle.teams!!
        assertThat(teams[0][0].brawler!!.name).isNull()
        assertThat(battle.starPlayer!!.brawler!!.name).isNull()
        assertThat(teams[0][1].brawler!!.name).isEqualTo("SHADE")
    }

    private fun getStatsBattles(): List<BattleResultResponse> {
        server
            .expect(requestTo("http://localhost/v1/players/%23AAA1/battlelog"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/battlelog-team-player-stats.json"), MediaType.APPLICATION_JSON))
        return sut.getPlayerRecentBattles("#AAA1").items.map { it.battle }
    }

    @Test
    fun `전투 팀원의 stats 와 밴된 브롤러를 읽는다`() {
        val player = getStatsBattles()[0].teams!![0][0]

        assertThat(player.stats)
            .isEqualTo(
                BattleResultPlayerStatsResponse(
                    kills = 3,
                    deaths = 2,
                    damageDealt = 25438,
                    healing = 1200,
                    damageTaken = 18021,
                    modeStat = BattleResultPlayerModeStatResponse("goals", 1),
                ),
            )
        assertThat(player.bannedBrawler).isEqualTo(BattleResultBannedBrawlerResponse(16000022, "TICK"))
    }

    @Test
    fun `modeStat 이 없는 stats 를 읽는다`() {
        val player = getStatsBattles()[1].teams!![0][0]

        assertThat(player.stats!!.modeStat).isNull()
        assertThat(player.stats!!.kills).isEqualTo(1)
    }

    @Test
    fun `값이 빠진 stats 는 0 으로 읽는다`() {
        val player = getStatsBattles()[1].teams!![1][0]

        assertThat(player.stats).isEqualTo(BattleResultPlayerStatsResponse())
    }

    @Test
    fun `stats 와 밴된 브롤러가 없는 팀원을 읽는다`() {
        val player = getStatsBattles()[2].players!![0]

        assertThat(player.stats).isNull()
        assertThat(player.bannedBrawler).isNull()
    }

    private fun getBattleWithLevel(levelField: String): BattleResultResponse {
        server
            .expect(requestTo("http://localhost/v1/players/%23AAA1/battlelog"))
            .andRespond(
                withSuccess(
                    """
                    {
                      "items": [
                        {
                          "battleTime": "20261102T010203.000Z",
                          "event": { "id": 0, "mode": "unknown", "modeId": 0, "map": null },
                          "battle": {
                            "mode": "lastStand",
                            "type": "soloRanked",
                            "result": "victory",
                            "duration": 120,
                            $levelField
                            "players": []
                          }
                        }
                      ],
                      "paging": { "cursors": {} }
                    }
                    """.trimIndent(),
                    MediaType.APPLICATION_JSON,
                ),
            )
        return sut
            .getPlayerRecentBattles("#AAA1")
            .items
            .single()
            .battle
    }

    @Test
    fun `난이도가 있으면 읽는다`() {
        val battle = getBattleWithLevel(""""level": {"name": "Impossible VI", "id": 10},""")

        assertThat(battle.level!!.id).isEqualTo(10)
        assertThat(battle.level!!.name).isEqualTo("Impossible VI")
    }

    @Test
    fun `난이도가 없으면 null 이다`() {
        val battle = getBattleWithLevel("")

        assertThat(battle.level).isNull()
    }

    @Test
    fun `난이도의 키가 이름 하나만 와도 읽기가 깨지지 않는다`() {
        val battle = getBattleWithLevel(""""level": {"name": "X"},""")

        assertThat(battle.level!!.id).isNull()
        assertThat(battle.level!!.name).isEqualTo("X")
    }

    @Test
    fun `난이도의 키가 ID 하나만 와도 읽기가 깨지지 않는다`() {
        val battle = getBattleWithLevel(""""level": {"id": 3},""")

        assertThat(battle.level!!.id).isEqualTo(3)
        assertThat(battle.level!!.name).isNull()
    }

    @Test
    fun `난이도가 빈 객체여도 읽기가 깨지지 않는다`() {
        val battle = getBattleWithLevel(""""level": {},""")

        assertThat(battle.level!!.id).isNull()
        assertThat(battle.level!!.name).isNull()
    }

    @Test
    fun `nameColor 가 null 인 플레이어 응답을 디코딩한다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1/players/%2388J8Q9RPV"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/player-name-color-null.json"), MediaType.APPLICATION_JSON))

        // when
        val result = sut.getPlayerInformation("#88J8Q9RPV")

        // then
        assertThat(result.nameColor).isNull()
        assertThat(result.name).isEqualTo("Player")
    }

    @Test
    fun `빈 club 객체가 있는 플레이어 응답을 디코딩한다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1/players/%2388J8Q9RPV"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/player-empty-club.json"), MediaType.APPLICATION_JSON))

        // when
        val result = sut.getPlayerInformation("#88J8Q9RPV")

        // then
        assertThat(result.club!!.tag).isNull()
        assertThat(result.club!!.name).isNull()
    }

    @Test
    fun `nameColor 가 null 인 클럽 멤버를 디코딩한다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1/clubs/%232U8CVLQQ9"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/club-name-color-null.json"), MediaType.APPLICATION_JSON))

        // when
        val result = sut.getClub("#2U8CVLQQ9")

        // then
        assertThat(result.members.single().nameColor).isNull()
        assertThat(result.members.single().name).isEqualTo("Player")
    }

    @Test
    fun `nameColor 가 null 인 랭킹 항목을 디코딩한다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1/rankings/kr/players"))
            .andRespond(withSuccess(ClassPathResource("brawlstars/ranking-name-color-null.json"), MediaType.APPLICATION_JSON))

        // when
        val result = sut.getPlayerRanking("kr")

        // then
        assertThat(result.items.single().nameColor).isNull()
        assertThat(result.items.single().name).isEqualTo("Player")
    }

    @Test
    fun `API 명세는 application octet-stream 본문을 문자열로 받는다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1"))
            .andRespond(withSuccess("swagger: \"2.0\"", MediaType.APPLICATION_OCTET_STREAM))

        // when
        val result = sut.getApiSpec()

        // then
        assertThat(result).isEqualTo("swagger: \"2.0\"")
    }

    @Test
    fun `브롤러 랭킹은 국가와 브롤러 ID 경로로 쿼리 없이 GET 한다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1/rankings/kr/brawlers/16000000"))
            .andExpect(method(HttpMethod.GET))
            .andRespond(withSuccess("""{"items":[],"paging":null}""", MediaType.APPLICATION_JSON))

        // when
        val result = sut.getBrawlerRanking("kr", 16000000L)

        // then
        assertThat(result.items).isEmpty()
    }

    @Test
    fun `404 는 HttpClientErrorException NotFound 로 올린다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1/players/%2388J8Q9RPV/battlelog"))
            .andRespond(withStatus(HttpStatus.NOT_FOUND))

        // when
        val thrown = catchThrowableOfType(HttpClientErrorException.NotFound::class.java) { sut.getPlayerRecentBattles("#88J8Q9RPV") }

        // then
        assertThat(thrown).isNotNull()
    }

    @Test
    fun `503 은 HttpServerErrorException ServiceUnavailable 로 올린다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1/players/%2388J8Q9RPV/battlelog"))
            .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE))

        // when
        val thrown =
            catchThrowableOfType(HttpServerErrorException.ServiceUnavailable::class.java) {
                sut.getPlayerRecentBattles("#88J8Q9RPV")
            }

        // then
        assertThat(thrown).isNotNull()
    }

    @Test
    fun `해석 실패는 RestClientException 이고 RestClientResponseException 이 아니다`() {
        // given
        server
            .expect(requestTo("http://localhost/v1/players/%2388J8Q9RPV/battlelog"))
            .andRespond(withSuccess("{", MediaType.APPLICATION_JSON))

        // when
        val thrown = catchThrowableOfType(RestClientException::class.java) { sut.getPlayerRecentBattles("#88J8Q9RPV") }

        // then
        assertThat(thrown).isNotNull()
        assertThat(thrown).isNotInstanceOf(RestClientResponseException::class.java)
    }
}
