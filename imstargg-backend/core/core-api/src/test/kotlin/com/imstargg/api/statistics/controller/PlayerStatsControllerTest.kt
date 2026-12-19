package com.imstargg.api.statistics.controller

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.statistics.controller.query.PlayerStatsQueryComposer
import com.imstargg.api.statistics.controller.response.PlayerBrawlerRoleStatsResponse
import com.imstargg.api.statistics.controller.response.PlayerBrawlerStatsResponse
import com.imstargg.core.enums.BrawlPassSeason
import com.imstargg.core.enums.RankedSeason
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import io.mockk.verify
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

@AutoConfigureMockMvc
class PlayerStatsControllerTest(
    @Autowired private val mockMvc: MockMvc,
) : CoreApiContextTest() {
    @MockkBean(relaxed = true)
    private lateinit var clock: Clock

    @MockkBean(relaxed = true)
    private lateinit var playerStatsQueryComposer: PlayerStatsQueryComposer

    @BeforeEach
    fun setUp() {
        every { clock.instant() } returns Instant.parse("2025-08-01T00:00:00Z")
        every { clock.zone } returns ZoneOffset.UTC
    }

    @Test
    fun `랭크 브롤러 통계와 역할 통계는 1 미만이거나 아직 오지 않은 seasonNumber 면 400 이다`() {
        val future = BrawlPassSeason.current(clock).number + 1
        listOf("brawler", "brawler-role").forEach { path ->
            listOf("0", "-1", "$future", "2147483647").forEach { seasonNumber ->
                mockMvc
                    .get("/v1/statistics/players/%23TAG/$path/ranked?seasonNumber=$seasonNumber")
                    .andExpect {
                        status { isBadRequest() }
                        jsonPath("$.errorType") { value("INVALID_REQUEST") }
                    }
            }
        }
    }

    @Test
    fun `랭크 브롤러 통계는 현재 시즌까지의 seasonNumber 로 해당 시즌을 조회한다`() {
        val current = BrawlPassSeason.current(clock)
        every { playerStatsQueryComposer.getRankedBrawlerStats(BrawlStarsTag("#TAG"), any()) } returns
            PlayerBrawlerStatsResponse(
                startBattleDate = LocalDate.of(2025, 7, 1),
                endBattleDate = LocalDate.of(2025, 7, 31),
                totalBattleCount = 0,
                items = emptyList(),
            )

        mockMvc
            .get("/v1/statistics/players/{tag}/brawler/ranked?seasonNumber=${current.number}", "#TAG")
            .andExpect { status { isOk() } }
        verify { playerStatsQueryComposer.getRankedBrawlerStats(BrawlStarsTag("#TAG"), match { it.number == current.number }) }
    }

    @Test
    fun `경쟁전 브롤러 통계는 범위 밖 seasonId 면 400 이다`() {
        listOf("2147483647", "30", "0", "36").forEach { seasonId ->
            mockMvc
                .get("/v1/statistics/players/%23TAG/brawler/solo-ranked?seasonId=$seasonId")
                .andExpect {
                    status { isBadRequest() }
                    jsonPath("$.errorType") { value("INVALID_REQUEST") }
                }
        }
    }

    @Test
    fun `경쟁전 브롤러 역할 통계는 범위 밖 seasonId 면 400 이다`() {
        listOf("2147483647", "30", "0", "36").forEach { seasonId ->
            mockMvc
                .get("/v1/statistics/players/%23TAG/brawler-role/solo-ranked?seasonId=$seasonId")
                .andExpect {
                    status { isBadRequest() }
                    jsonPath("$.errorType") { value("INVALID_REQUEST") }
                }
        }
    }

    @Test
    fun `경쟁전 브롤러 통계는 유효한 seasonId 로 해당 시즌을 조회한다`() {
        val season = RankedSeason.all(clock).first()
        every { playerStatsQueryComposer.getSoloRankedBrawlerStats(BrawlStarsTag("#TAG"), any()) } returns
            PlayerBrawlerStatsResponse(
                startBattleDate = LocalDate.of(2025, 7, 1),
                endBattleDate = LocalDate.of(2025, 7, 31),
                totalBattleCount = 0,
                items = emptyList(),
            )

        mockMvc
            .get("/v1/statistics/players/{tag}/brawler/solo-ranked?seasonId=${season.id}", "#TAG")
            .andExpect { status { isOk() } }
        verify { playerStatsQueryComposer.getSoloRankedBrawlerStats(BrawlStarsTag("#TAG"), match { it.id == season.id }) }
    }

    @Test
    fun `경쟁전 브롤러 통계는 seasonId 가 없으면 현재 시즌을 조회한다`() {
        val current = RankedSeason.current(clock)
        every { playerStatsQueryComposer.getSoloRankedBrawlerStats(BrawlStarsTag("#TAG"), any()) } returns
            PlayerBrawlerStatsResponse(
                startBattleDate = LocalDate.of(2025, 7, 1),
                endBattleDate = LocalDate.of(2025, 7, 31),
                totalBattleCount = 0,
                items = emptyList(),
            )

        mockMvc
            .get("/v1/statistics/players/{tag}/brawler/solo-ranked", "#TAG")
            .andExpect { status { isOk() } }
        verify { playerStatsQueryComposer.getSoloRankedBrawlerStats(BrawlStarsTag("#TAG"), match { it.id == current.id }) }
    }

    @Test
    fun `경쟁전 브롤러 역할 통계는 유효한 seasonId 로 해당 시즌을 조회한다`() {
        val season = RankedSeason.all(clock).first()
        every { playerStatsQueryComposer.getSoloRankedBrawlerRoleStats(BrawlStarsTag("#TAG"), any()) } returns
            PlayerBrawlerRoleStatsResponse(
                startBattleDate = LocalDate.of(2025, 7, 1),
                endBattleDate = LocalDate.of(2025, 7, 31),
                totalBattleCount = 0,
                items = emptyList(),
            )

        mockMvc
            .get("/v1/statistics/players/{tag}/brawler-role/solo-ranked?seasonId=${season.id}", "#TAG")
            .andExpect { status { isOk() } }
        verify { playerStatsQueryComposer.getSoloRankedBrawlerRoleStats(BrawlStarsTag("#TAG"), match { it.id == season.id }) }
    }
}
