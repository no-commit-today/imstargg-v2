package com.imstargg.api.statistics.controller

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.statistics.controller.query.PlayerPercentileQueryComposer
import com.imstargg.api.statistics.controller.response.PlayerBrawlerPercentileResponse
import com.imstargg.api.statistics.controller.response.PlayerPercentileResponse
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@AutoConfigureMockMvc
class PlayerPercentileControllerTest(
    @Autowired private val mockMvc: MockMvc,
) : CoreApiContextTest() {
    @MockkBean(relaxed = true)
    private lateinit var playerPercentileQueryComposer: PlayerPercentileQueryComposer

    @Test
    fun `백분위를 200 으로 돌려준다`() {
        // given
        every { playerPercentileQueryComposer.getPercentile(BrawlStarsTag("#TAG")) } returns
            PlayerPercentileResponse(
                trophy = "8.07",
                ranked = null,
                brawlers = listOf(PlayerBrawlerPercentileResponse(brawlerId = 16000000L, trophy = "84.00")),
            )

        // when & then
        mockMvc.get("/v1/statistics/players/{tag}/percentile", "#TAG").andExpect {
            status { isOk() }
            jsonPath("$.trophy") { value("8.07") }
            jsonPath("$.ranked") { value(null) }
            jsonPath("$.brawlers[0].brawlerId") { value(16000000) }
            jsonPath("$.brawlers[0].trophy") { value("84.00") }
            jsonPath("$.length()") { value(3) } // 표기 값 밖의 필드가 없다
        }
    }

    @Test
    fun `값이 없어도 200 이다`() {
        // given
        every { playerPercentileQueryComposer.getPercentile(BrawlStarsTag("#TAG")) } returns PlayerPercentileResponse.EMPTY

        // when & then
        mockMvc.get("/v1/statistics/players/{tag}/percentile", "#TAG").andExpect {
            status { isOk() }
            jsonPath("$.brawlers.length()") { value(0) }
        }
    }

    @Test
    fun `꼴이 틀린 태그는 같은 자리의 플레이어 통계와 같은 상태 코드다`() {
        // given
        val sibling =
            mockMvc
                .get("/v1/statistics/players/abc/brawler/ranked")
                .andReturn()
                .response.status

        // when
        val result =
            mockMvc
                .get("/v1/statistics/players/abc/percentile")
                .andReturn()
                .response.status

        // then
        assertThat(result).isEqualTo(sibling)
    }
}
