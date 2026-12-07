package com.imstargg.api.brawlstars.controller

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.application.BrawlerInfoService
import com.imstargg.api.brawlstars.application.BrawlerService
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.Messages
import com.imstargg.api.brawlstars.domain.brawler.Brawler
import com.imstargg.api.brawlstars.domain.brawler.BrawlerItems
import com.imstargg.api.brawlstars.domain.brawler.BrawlerWithItems
import com.imstargg.api.brawlstars.domain.brawler.Gadget
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@AutoConfigureMockMvc
class BrawlerControllerTest(
    @Autowired private val mockMvc: MockMvc,
) : CoreApiContextTest() {
    @MockkBean(relaxed = true)
    private lateinit var brawlerService: BrawlerService

    @MockkBean(relaxed = true)
    private lateinit var brawlerInfoService: BrawlerInfoService

    @Test
    fun `브롤러 목록 응답은 핀 그림 주소를 싣고 없으면 null 로 둔다`() {
        // given
        every { brawlerService.getAll() } returns
            listOf(
                brawler(id = 16000000L, pinImageUrl = "https://cdn.test/brawler/pin/16000000.webp"),
                brawler(id = 16000001L, pinImageUrl = null),
            )

        // when // then
        mockMvc
            .get("/v1/brawlers")
            .andExpect {
                status { isOk() }
                jsonPath("$.content[0].pinImageUrl") { value("https://cdn.test/brawler/pin/16000000.webp") }
                jsonPath("$.content[1].pinImageUrl") { value(null as Any?) }
            }
    }

    @Test
    fun `브롤러 상세 응답은 브롤러의 핀 그림 주소를 싣는다`() {
        // given
        every { brawlerService.getBrawlerWithItems(BrawlStarsId(16000000L)) } returns
            BrawlerWithItems(
                brawler = brawler(id = 16000000L, pinImageUrl = "https://cdn.test/brawler/pin/16000000.webp"),
                items =
                    BrawlerItems(
                        gadgets = emptyList(),
                        gears = emptyList(),
                        starPowers = emptyList(),
                        hyperCharge = null,
                        buffies = null,
                    ),
            )

        // when // then
        mockMvc
            .get("/v1/brawlers/{id}", 16000000L)
            .andExpect {
                status { isOk() }
                jsonPath("$.brawler.pinImageUrl") { value("https://cdn.test/brawler/pin/16000000.webp") }
            }
    }

    @Test
    fun `아이템 응답은 버피 상태 이미지 주소를 싣고 없으면 칸을 내리지 않는다`() {
        // given
        every { brawlerService.getBrawlerWithItems(BrawlStarsId(16000061L)) } returns
            BrawlerWithItems(
                brawler = brawler(id = 16000061L, pinImageUrl = null),
                items =
                    BrawlerItems(
                        gadgets =
                            listOf(
                                Gadget(
                                    id = BrawlStarsId(23000513L),
                                    name = Messages(emptyMap()),
                                    imageUrl = "https://cdn.test/gadget/23000513.webp",
                                    buffyStateImageUrl = "https://cdn.test/gadget/buffy/23000513.webp",
                                ),
                                Gadget(
                                    id = BrawlStarsId(23000514L),
                                    name = Messages(emptyMap()),
                                    imageUrl = null,
                                    buffyStateImageUrl = null,
                                ),
                            ),
                        gears = emptyList(),
                        starPowers = emptyList(),
                        hyperCharge = null,
                        buffies = null,
                    ),
            )

        // when // then
        mockMvc
            .get("/v1/brawlers/{id}", 16000061L)
            .andExpect {
                status { isOk() }
                jsonPath("$.items.gadgets[0].buffyStateImageUrl") { value("https://cdn.test/gadget/buffy/23000513.webp") }
                jsonPath("$.items.gadgets[0].imageUrl") { value("https://cdn.test/gadget/23000513.webp") }
                jsonPath("$.items.gadgets[1].buffyStateImageUrl") { doesNotExist() }
                jsonPath("$.items.gadgets[1].imageUrl") { value(null as Any?) }
            }
    }

    private fun brawler(
        id: Long,
        pinImageUrl: String?,
    ) = Brawler(
        id = BrawlStarsId(id),
        name = Messages(emptyMap()),
        rarity = BrawlerRarity.STARTING_BRAWLER,
        role = BrawlerRole.DAMAGE_DEALER,
        portraitImageUrl = null,
        pinImageUrl = pinImageUrl,
    )
}
