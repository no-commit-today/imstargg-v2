package com.imstargg.api.brawlstars.controller

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.application.BrawlerInfoService
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.brawler.BrawlerInfo
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@AutoConfigureMockMvc
class BrawlerInfoControllerTest(
    @Autowired private val mockMvc: MockMvc,
) : CoreApiContextTest() {
    @MockkBean(relaxed = true)
    private lateinit var brawlerInfoService: BrawlerInfoService

    @Test
    fun `문서를 본문으로 준다`() {
        // given
        every { brawlerInfoService.get(BrawlStarsId(16000000L)) } returns
            BrawlerInfo(
                brawlerId = BrawlStarsId(16000000L),
                document =
                    mapOf(
                        "brawlStarsId" to 16000000L,
                        "documentVersion" to 1,
                        "gameVersion" to "63.199",
                        "level" to 11,
                        "gadgets" to
                            listOf(
                                mapOf(
                                    "brawlStarsId" to 23000255L,
                                    "description" to
                                        mapOf(
                                            "sentence" to "{VALUE1} 회복한다",
                                            "values" to mapOf("VALUE1" to null),
                                        ),
                                ),
                            ),
                    ),
            )

        // when // then
        mockMvc
            .get("/v1/brawlers/{id}/info", 16000000L)
            .andExpect {
                status { isOk() }
                jsonPath("$.brawlStarsId") { value(16000000L) }
                jsonPath("$.gadgets[0].description.values['VALUE1']") { value(null as Any?) }
            }
    }

    @Test
    fun `문서가 없으면 404 다`() {
        // given
        every { brawlerInfoService.get(BrawlStarsId(16000000L)) } throws
            CoreException(ErrorType.NOT_FOUND, "brawlerId=16000000")

        // when // then
        mockMvc
            .get("/v1/brawlers/{id}/info", 16000000L)
            .andExpect {
                status { isNotFound() }
                jsonPath("$.errorType") { value("NOT_FOUND") }
            }
    }
}
