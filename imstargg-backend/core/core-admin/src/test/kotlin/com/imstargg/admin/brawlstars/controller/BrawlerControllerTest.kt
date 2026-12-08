package com.imstargg.admin.brawlstars.controller

import com.imstargg.CoreAdminContextTest
import com.imstargg.admin.brawlstars.application.BrawlerService
import com.imstargg.admin.brawlstars.application.GearService
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.BuffyType
import com.imstargg.core.enums.GearRarity
import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@AutoConfigureMockMvc
class BrawlerControllerTest
    @Autowired
    constructor(
        private val mockMvc: MockMvc,
        private val brawlerService: BrawlerService,
        private val gearService: GearService,
        private val cleanUp: CleanUp,
    ) : CoreAdminContextTest() {
        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        @Test
        fun `브롤러 상세는 하위 항목과 기어를 응답 필드로 풀어서 준다`() {
            // given
            gearService.create(
                brawlStarsId = 62000000L,
                rarity = GearRarity.EPIC,
                names = mapOf(Language.KOREAN to "속도"),
            )
            gearService.create(
                brawlStarsId = 62000001L,
                rarity = GearRarity.MYTHIC,
                names = mapOf(Language.KOREAN to "방어"),
            )
            brawlerService.createBrawler(
                brawlStarsId = 16000000L,
                rarity = BrawlerRarity.MYTHIC,
                role = BrawlerRole.DAMAGE_DEALER,
                names = mapOf(Language.KOREAN to "셸리", Language.ENGLISH to "Shelly"),
                gearBrawlStarsIds = setOf(62000000L),
            )
            brawlerService.createStarPower(
                brawlerBrawlStarsId = 16000000L,
                brawlStarsId = 23000100L,
                names = mapOf(Language.KOREAN to "조개 충격"),
            )
            brawlerService.createGadget(
                brawlerBrawlStarsId = 16000000L,
                brawlStarsId = 23000200L,
                names = mapOf(Language.KOREAN to "빠른 사격"),
            )
            brawlerService.createHyperCharge(
                brawlerBrawlStarsId = 16000000L,
                brawlStarsId = 23000300L,
                names = mapOf(Language.KOREAN to "초강력"),
            )
            brawlerService.createBuffy(brawlerBrawlStarsId = 16000000L, type = BuffyType.GADGET)

            // when & then
            mockMvc
                .get("/brawlers/16000000")
                .andExpect {
                    status { isOk() }
                    jsonPath("$.brawlStarsId") { value(16000000) }
                    jsonPath("$.names.KOREAN") { value("셸리") }
                    jsonPath("$.names.ENGLISH") { value("Shelly") }
                    jsonPath("$.rarity") { value("MYTHIC") }
                    jsonPath("$.role") { value("DAMAGE_DEALER") }
                    jsonPath("$.imageUrl") { value(null as String?) }
                    jsonPath("$.starPowers.length()") { value(1) }
                    jsonPath("$.starPowers[0].brawlStarsId") { value(23000100) }
                    jsonPath("$.starPowers[0].names.KOREAN") { value("조개 충격") }
                    jsonPath("$.gadgets[0].brawlStarsId") { value(23000200) }
                    jsonPath("$.gadgets[0].names.KOREAN") { value("빠른 사격") }
                    jsonPath("$.hyperCharges[0].brawlStarsId") { value(23000300) }
                    jsonPath("$.hyperCharges[0].names.KOREAN") { value("초강력") }
                    jsonPath("$.buffies.length()") { value(1) }
                    jsonPath("$.buffies[0].type") { value("GADGET") }
                    jsonPath("$.linkedGearBrawlStarsIds.length()") { value(1) }
                    jsonPath("$.linkedGearBrawlStarsIds[0]") { value(62000000) }
                    jsonPath("$.allGears.length()") { value(2) }
                    jsonPath("$.allGears[?(@.brawlStarsId==62000001)].rarity") { value("MYTHIC") }
                    jsonPath("$.allGears[?(@.brawlStarsId==62000001)].names.KOREAN") { value("방어") }
                }
        }

        @Test
        fun `없는 브롤러의 상세는 404 이다`() {
            mockMvc
                .get("/brawlers/16999999")
                .andExpect { status { isNotFound() } }
        }
    }
