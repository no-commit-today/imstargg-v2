package com.imstargg.core.api.controller.v1

import com.imstargg.CoreApiContextTest
import com.imstargg.core.application.brawlstars.BrawlerInfoService
import com.imstargg.core.application.brawlstars.BrawlerService
import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.core.domain.brawlstars.Messages
import com.imstargg.core.domain.brawlstars.brawler.Brawler
import com.imstargg.core.domain.brawlstars.brawler.BrawlerItems
import com.imstargg.core.domain.brawlstars.brawler.BrawlerWithItems
import com.imstargg.core.domain.brawlstars.brawler.Gadget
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
    fun `아이템 응답은 버피 상태 이미지 주소를 싣고 없으면 칸을 내리지 않는다`() {
        // given
        every { brawlerService.getBrawlerWithItems(BrawlStarsId(16000061L)) } returns
            BrawlerWithItems(
                brawler =
                    Brawler(
                        id = BrawlStarsId(16000061L),
                        name = Messages(emptyMap()),
                        rarity = BrawlerRarity.STARTING_BRAWLER,
                        role = BrawlerRole.DAMAGE_DEALER,
                        portraitImageUrl = null,
                    ),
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
}
