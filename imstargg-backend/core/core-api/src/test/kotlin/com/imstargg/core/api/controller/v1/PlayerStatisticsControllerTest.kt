package com.imstargg.core.api.controller.v1

import com.imstargg.CoreApiContextTest
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset

@AutoConfigureMockMvc
class PlayerStatisticsControllerTest(
    @Autowired private val mockMvc: MockMvc,
) : CoreApiContextTest() {
    @MockkBean(relaxed = true)
    private lateinit var clock: Clock

    @BeforeEach
    fun setUp() {
        every { clock.instant() } returns Instant.parse("2025-08-01T00:00:00Z")
        every { clock.zone } returns ZoneOffset.UTC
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
}
