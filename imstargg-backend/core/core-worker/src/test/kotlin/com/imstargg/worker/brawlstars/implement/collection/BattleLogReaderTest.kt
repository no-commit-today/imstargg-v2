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

class BattleLogReaderTest {
    private val brawlStarsClient = mockk<BrawlStarsClient>()
    private val sut = BattleLogReader(brawlStarsClient)

    @Test
    fun `battlelog 를 받아 요청한 태그의 전투로 만든다`() {
        // given
        val tag = "#READ1"
        every { brawlStarsClient.getPlayerRecentBattles(tag) } returns
            ListResponse(items = listOf(createBattleResponse(tag), createBattleResponse(tag, minute = 5)), paging = null)

        // when
        val result = sut.read(tag)

        // then
        assertThat(result).hasSize(2)
        assertThat(result).allMatch { it.playerBrawlStarsTag == tag }
    }

    @Test
    fun `전투를 만들 태그를 따로 받으면 그 태그로 만든다`() {
        // given
        every { brawlStarsClient.getPlayerRecentBattles("#READREQ") } returns
            ListResponse(items = listOf(createBattleResponse("#READOWNER")), paging = null)

        // when
        val result = sut.read(tag = "#READREQ", playerTag = "#READOWNER")

        // then
        assertThat(result.single().playerBrawlStarsTag).isEqualTo("#READOWNER")
    }

    @Test
    fun `battlelog 가 404 면 예외를 그대로 올린다`() {
        // given
        val tag = "#READ404"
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
    ) = BattleResponse(
        battleTime = OffsetDateTime.parse("2026-04-01T10:00:00Z").plusMinutes(minute.toLong()),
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
                teams = listOf(listOf(createBattlePlayer(playerTag)), listOf(createBattlePlayer("#ENEMY"))),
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
