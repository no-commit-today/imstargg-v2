package com.imstargg.api.statistics.controller

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.controller.response.BrawlerResponse
import com.imstargg.api.brawlstars.controller.response.MessagesResponse
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.controller.query.StatsQueryComposer
import com.imstargg.api.statistics.controller.response.BrawlerEnemyResultStatsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerEventResultStatsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerPairResultStatsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerResultStatsResponse
import com.imstargg.api.statistics.controller.response.BrawlerTrioResultStatsItemResponse
import com.imstargg.api.statistics.controller.response.StatsPatchResponse
import com.imstargg.api.support.ListResponse
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.StatsTierRange
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import io.mockk.verify
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import java.time.Instant
import java.time.LocalDate

@AutoConfigureMockMvc
class StatsControllerTest(
    @Autowired private val mockMvc: MockMvc,
) : CoreApiContextTest() {
    @MockkBean(relaxed = true)
    private lateinit var statsQueryComposer: StatsQueryComposer

    @Test
    fun `패치 목록을 준다`() {
        every { statsQueryComposer.getPatches() } returns
            ListResponse(
                listOf(
                    StatsPatchResponse(
                        patchDate = LocalDate.of(2026, 11, 11),
                        lastBattleAt = Instant.parse("2026-11-20T00:10:00Z"),
                    ),
                ),
            )

        mockMvc
            .get("/v1/statistics/patches")
            .andExpect {
                status { isOk() }
                jsonPath("$.content[0].patchDate") { value("2026-11-11") }
                jsonPath("$.content[0].lastBattleAt") { value("2026-11-20T00:10:00Z") }
            }
    }

    @Test
    fun `pair result 에 brawlerId 가 없으면 400`() {
        mockMvc
            .get("/v1/statistics/brawler/pair/result") {
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
            }.andExpect {
                status { isBadRequest() }
            }
    }

    @Test
    fun `pair result 의 legacy sort 파라미터와 eventId 는 무시한다`() {
        mockMvc
            .get("/v1/statistics/brawler/pair/result") {
                param("eventId", "1")
                param("brawlerId", "16000000")
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
                param("sortBy", "IGNORED")
                param("sortOrder", "SIDEWAYS")
            }.andExpect {
                status { isOk() }
            }
    }

    @Test
    fun `enemy result 의 legacy sort 파라미터와 eventId 는 무시한다`() {
        mockMvc
            .get("/v1/statistics/brawler/enemy/result") {
                param("eventId", "1")
                param("brawlerId", "16000000")
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
                param("sortBy", "IGNORED")
                param("sortOrder", "SIDEWAYS")
            }.andExpect {
                status { isOk() }
            }
    }

    @Test
    fun `brawler trio result 에 tierRange 가 없으면 400`() {
        mockMvc
            .get("/v1/statistics/brawler/trio/result") {
                param("brawlerId", "16000000")
                param("patchDate", "2026-11-11")
            }.andExpect {
                status { isBadRequest() }
            }
    }

    @Test
    fun `brawler trio result 는 필수 파라미터가 있으면 200`() {
        mockMvc
            .get("/v1/statistics/brawler/trio/result") {
                param("brawlerId", "16000000")
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
            }.andExpect {
                status { isOk() }
            }
    }

    @Test
    fun `전체 조합 순위 endpoint 는 삭제되어 404`() {
        listOf("/v1/statistics/pair/result", "/v1/statistics/trio/result").forEach { path ->
            mockMvc
                .get(path) {
                    param("tierRange", "TROPHY_1000_PLUS")
                    param("patchDate", "2026-11-11")
                }.andExpect {
                    status { isNotFound() }
                }
        }
    }

    @Test
    fun `패치일이 날짜 형식이 아니면 400 이다`() {
        listOf("2026-11-1", "LAST_WEEK").forEach { patchDate ->
            patchStatsRequests.forEach { (path, params) ->
                mockMvc
                    .get(path) {
                        params.forEach { (name, value) -> param(name, value) }
                        param("patchDate", patchDate)
                    }.andExpect {
                        status { isBadRequest() }
                    }
            }
        }
    }

    @Test
    fun `패치일 없이 옛 기간만 보내면 400 이다`() {
        patchStatsRequests.forEach { (path, params) ->
            mockMvc
                .get(path) {
                    params.forEach { (name, value) -> param(name, value) }
                    param("dateRange", "THIS_WEEK")
                }.andExpect {
                    status { isBadRequest() }
                }
        }
    }

    @Test
    fun `옛 기간 파라미터가 함께 와도 무시한다`() {
        // given
        every { statsQueryComposer.getBrawlerResultStats(eventId = any(), tierRange = any(), patchDate = any()) } returns
            BrawlerResultStatsResponse(totalBattleCount = 0, items = emptyList())

        // when
        patchStatsRequests.forEach { (path, params) ->
            mockMvc
                .get(path) {
                    params.forEach { (name, value) -> param(name, value) }
                    param("patchDate", "2026-11-11")
                    param("dateRange", "THIS_WEEK")
                }.andExpect {
                    status { isOk() }
                }
        }

        // then
        val patchDate = LocalDate.of(2026, 11, 11)
        verify {
            statsQueryComposer.getBrawlerResultStats(eventId = null, tierRange = any(), patchDate = patchDate)
            statsQueryComposer.getBrawlerRankStats(eventId = any(), tierRange = any(), patchDate = patchDate)
            statsQueryComposer.getBrawlerEventResultStats(brawlerId = any(), tierRange = any(), patchDate = patchDate)
            statsQueryComposer.getEnemyResultStats(brawlerId = any(), tierRange = any(), patchDate = patchDate)
            statsQueryComposer.getBrawlerPairResultStats(brawlerId = any(), tierRange = any(), patchDate = patchDate)
            statsQueryComposer.getBrawlerTrioResultStats(brawlerId = any(), tierRange = any(), patchDate = patchDate)
        }
    }

    @Test
    fun `일별 통계 경로는 없다`() {
        mockMvc
            .get("/v1/statistics/brawler/result/daily") {
                param("brawlerId", "16000000")
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
            }.andExpect {
                status { isNotFound() }
            }
    }

    @Test
    fun `pair result 응답 형태`() {
        every { statsQueryComposer.getBrawlerPairResultStats(brawlerId = any(), tierRange = any(), patchDate = any()) } returns
            listOf(
                BrawlerPairResultStatsItemResponse(
                    brawler = brawler(16000000L),
                    pairBrawler = brawler(16000001L),
                    battleCount = 120L,
                    pickRate = 0.0034,
                    winRate = 0.55,
                ),
            )

        mockMvc
            .get("/v1/statistics/brawler/pair/result") {
                param("brawlerId", "16000000")
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
            }.andExpect {
                status { isOk() }
                jsonPath("$.content[0].brawler.id") { value(16000000) }
                jsonPath("$.content[0].pairBrawler.id") { value(16000001) }
                jsonPath("$.content[0].battleCount") { value(120) }
                jsonPath("$.content[0].pickRate") { value(0.0034) }
                jsonPath("$.content[0].winRate") { value(0.55) }
                jsonPath("$.content[0].tierScore") { doesNotExist() }
                jsonPath("$.content[0].tier") { doesNotExist() }
            }
    }

    @Test
    fun `enemy result 응답 형태`() {
        every { statsQueryComposer.getEnemyResultStats(brawlerId = any(), tierRange = any(), patchDate = any()) } returns
            listOf(
                BrawlerEnemyResultStatsItemResponse(
                    brawler = brawler(16000000L),
                    enemyBrawler = brawler(16000002L),
                    battleCount = 90L,
                    pickRate = 0.2,
                    winRate = 0.45,
                ),
            )

        mockMvc
            .get("/v1/statistics/brawler/enemy/result") {
                param("brawlerId", "16000000")
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
            }.andExpect {
                status { isOk() }
                jsonPath("$.content[0].brawler.id") { value(16000000) }
                jsonPath("$.content[0].enemyBrawler.id") { value(16000002) }
                jsonPath("$.content[0].battleCount") { value(90) }
                jsonPath("$.content[0].pickRate") { value(0.2) }
                jsonPath("$.content[0].winRate") { value(0.45) }
                jsonPath("$.content[0].tierScore") { doesNotExist() }
                jsonPath("$.content[0].tier") { doesNotExist() }
            }
    }

    @Test
    fun `event result 응답 형태`() {
        every { statsQueryComposer.getBrawlerEventResultStats(brawlerId = any(), tierRange = any(), patchDate = any()) } returns
            listOf(BrawlerEventResultStatsItemResponse(eventId = 15000007L, battleCount = 49411L, winRate = 0.497))

        mockMvc
            .get("/v1/statistics/brawler/event/result") {
                param("brawlerId", "16000000")
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
            }.andExpect {
                status { isOk() }
                jsonPath("$.content[0].eventId") { value(15000007) }
                jsonPath("$.content[0].battleCount") { value(49411) }
                jsonPath("$.content[0].winRate") { value(0.497) }
            }

        verify {
            statsQueryComposer.getBrawlerEventResultStats(
                brawlerId = BrawlStarsId(16000000L),
                tierRange = StatsTierRange.TROPHY_1000_PLUS,
                patchDate = LocalDate.of(2026, 11, 11),
            )
        }
    }

    @Test
    fun `event result 에 brawlerId 가 없으면 400`() {
        mockMvc
            .get("/v1/statistics/brawler/event/result") {
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
            }.andExpect {
                status { isBadRequest() }
            }
    }

    @Test
    fun `brawler trio result 응답 형태`() {
        every { statsQueryComposer.getBrawlerTrioResultStats(brawlerId = any(), tierRange = any(), patchDate = any()) } returns
            listOf(
                BrawlerTrioResultStatsItemResponse(
                    brawler = brawler(16000000L),
                    pairBrawlers = listOf(brawler(16000001L), brawler(16000002L)),
                    battleCount = 40L,
                    pickRate = 0.00012,
                    winRate = 0.6,
                ),
            )

        mockMvc
            .get("/v1/statistics/brawler/trio/result") {
                param("brawlerId", "16000000")
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
            }.andExpect {
                status { isOk() }
                jsonPath("$.content[0].brawler.id") { value(16000000) }
                jsonPath("$.content[0].pairBrawlers.length()") { value(2) }
                jsonPath("$.content[0].pairBrawlers[1].id") { value(16000002) }
                jsonPath("$.content[0].battleCount") { value(40) }
                jsonPath("$.content[0].tierScore") { doesNotExist() }
                jsonPath("$.content[0].tier") { doesNotExist() }
            }
    }

    @Test
    fun `pair rank endpoint 는 삭제되어 404`() {
        mockMvc
            .get("/v1/statistics/brawler/pair/rank") {
                param("eventId", "60000001")
                param("brawlerId", "16000000")
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
            }.andExpect {
                status { isNotFound() }
            }
    }

    @Test
    fun `team result endpoint 는 등록되어 있지 않다`() {
        mockMvc
            .get("/v1/statistics/brawler/team/result") {
                param("brawlerIds", "1", "2")
                param("teamSize", "SIZE_2")
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
            }.andExpect {
                status { isNotFound() }
            }
    }

    @Test
    fun `team rank endpoint 는 등록되어 있지 않다`() {
        mockMvc
            .get("/v1/statistics/brawler/team/rank") {
                param("eventId", "60000001")
                param("brawlerIds", "1", "2")
                param("teamSize", "SIZE_2")
                param("tierRange", "TROPHY_1000_PLUS")
                param("patchDate", "2026-11-11")
            }.andExpect {
                status { isNotFound() }
            }
    }

    /** 패치일을 받는 통계 여섯과 패치일 말고 필요한 파라미터. */
    private val patchStatsRequests =
        listOf(
            "/v1/statistics/brawler/result" to mapOf("tierRange" to "TROPHY_1000_PLUS"),
            "/v1/statistics/brawler/rank" to mapOf("eventId" to "60000001", "tierRange" to "TROPHY_1000_PLUS"),
            "/v1/statistics/brawler/event/result" to mapOf("brawlerId" to "16000000", "tierRange" to "TROPHY_1000_PLUS"),
            "/v1/statistics/brawler/enemy/result" to mapOf("brawlerId" to "16000000", "tierRange" to "TROPHY_1000_PLUS"),
            "/v1/statistics/brawler/pair/result" to mapOf("brawlerId" to "16000000", "tierRange" to "TROPHY_1000_PLUS"),
            "/v1/statistics/brawler/trio/result" to mapOf("brawlerId" to "16000000", "tierRange" to "TROPHY_1000_PLUS"),
        )

    private fun brawler(id: Long) =
        BrawlerResponse(
            id = id,
            name = MessagesResponse(mapOf("ko" to "브롤러$id", "en" to "Brawler$id")),
            rarity = BrawlerRarity.EPIC,
            role = BrawlerRole.TANK,
            portraitImageUrl = null,
            pinImageUrl = null,
        )
}
