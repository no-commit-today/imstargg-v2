package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.BattleResponse
import com.imstargg.client.brawlstars.response.BattleResultBrawlerResponse
import com.imstargg.client.brawlstars.response.BattleResultPlayerResponse
import com.imstargg.client.brawlstars.response.BattleResultResponse
import com.imstargg.client.brawlstars.response.EventResponse
import com.imstargg.client.brawlstars.response.ListResponse
import io.mockk.every
import io.mockk.mockk
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.web.client.HttpClientErrorException
import java.time.OffsetDateTime

class CollectionFullBattleLogReaderTest {
    private val brawlStarsClient = mockk<BrawlStarsClient>()
    private val sut = CollectionFullBattleLogReader(brawlStarsClient)

    @Test
    fun `응답의 전투마다 수집자 태그로 전투를 만든다`() {
        // given
        val tag = "#FULL1"
        every { brawlStarsClient.getPlayerRecentBattles(tag) } returns
            ListResponse(items = listOf(createBattleResponse(tag), createBattleResponse(tag, minute = 5)), paging = null)

        // when
        val result = sut.read(tag)

        // then
        assertThat(result.battles).hasSize(2)
        assertThat(result.battles).allMatch { it.playerBrawlStarsTag == tag }
        assertThat(result.battles.map { it.battleAt })
            .containsExactly(
                OffsetDateTime.parse("2026-12-12T10:00:00Z").toInstant(),
                OffsetDateTime.parse("2026-12-12T10:05:00Z").toInstant(),
            )
        assertThat(result.unbuildableCount).isZero()
    }

    @Test
    fun `만들 수 없는 전투는 건너뛰고 나머지를 주며 건너뛴 수를 센다`() {
        // given
        val tag = "#FULL2"
        every { brawlStarsClient.getPlayerRecentBattles(tag) } returns
            ListResponse(
                items =
                    listOf(
                        createBattleResponse(tag),
                        createBattleResponse(playerTag = tag, minute = 5, enemyTeam = emptyList()),
                        createBattleResponse(tag, minute = 10),
                    ),
                paging = null,
            )

        // when
        val result = sut.read(tag)

        // then
        assertThat(result.battles).hasSize(2)
        assertThat(result.battles.map { it.battleAt })
            .containsExactly(
                OffsetDateTime.parse("2026-12-12T10:00:00Z").toInstant(),
                OffsetDateTime.parse("2026-12-12T10:10:00Z").toInstant(),
            )
        assertThat(result.unbuildableCount).isEqualTo(1)
    }

    @Test
    fun `공식 API 의 예외는 그대로 올린다`() {
        // given
        val tag = "#FULL404"
        every { brawlStarsClient.getPlayerRecentBattles(tag) } throws
            HttpClientErrorException.create(HttpStatus.NOT_FOUND, "Not Found", HttpHeaders(), ByteArray(0), null)

        // when
        val thrown = catchThrowableOfType(HttpClientErrorException.NotFound::class.java) { sut.read(tag) }

        // then
        assertThat(thrown).isNotNull()
    }

    private fun createBattleResponse(
        playerTag: String,
        minute: Int = 0,
        enemyTeam: List<BattleResultPlayerResponse> = listOf(createBattlePlayer("#ENEMY")),
    ) = BattleResponse(
        battleTime = OffsetDateTime.parse("2026-12-12T10:00:00Z").plusMinutes(minute.toLong()),
        event = EventResponse(id = 15000001L, mode = "knockout", modeId = 20, map = "Test Map"),
        battle =
            BattleResultResponse(
                mode = "knockout",
                type = "ranked",
                result = "victory",
                duration = 117,
                rank = null,
                trophyChange = 8,
                starPlayer = null,
                teams = listOf(listOf(createBattlePlayer(playerTag)), enemyTeam),
                players = null,
            ),
    )

    private fun createBattlePlayer(tag: String) =
        BattleResultPlayerResponse(
            tag = tag,
            name = "Test",
            brawler = BattleResultBrawlerResponse(id = 16000000L, name = "SHELLY", power = 11, trophies = 500, trophyChange = 8),
            brawlers = null,
        )
}
