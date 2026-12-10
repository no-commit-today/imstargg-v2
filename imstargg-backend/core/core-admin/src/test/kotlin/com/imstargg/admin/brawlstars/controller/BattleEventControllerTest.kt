package com.imstargg.admin.brawlstars.controller

import com.imstargg.CoreAdminContextTest
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventModeJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post

@AutoConfigureMockMvc
class BattleEventControllerTest
    @Autowired
    constructor(
        private val mockMvc: MockMvc,
        private val battleEventModeJpaRepository: BattleEventModeJpaRepository,
        private val cleanUp: CleanUp,
    ) : CoreAdminContextTest() {
        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        @Test
        fun `이벤트 등록 요청은 modeBrawlStarsId 로 모드를 받는다`() {
            // given
            battleEventModeJpaRepository.save(BattleEventModeEntity(brawlStarsId = 48000000L, brawlStarsName = "gemGrab"))

            // when
            mockMvc
                .post("/events") {
                    contentType = MediaType.APPLICATION_JSON
                    content =
                        """{"brawlStarsId":15000000,"modeBrawlStarsId":48000000,"mapName":"Gem Fort","mapNames":{"KOREAN":"젬 요새"}}"""
                }.andExpect { status { isOk() } }

            // then
            mockMvc
                .get("/events")
                .andExpect {
                    status { isOk() }
                    jsonPath("$[0].brawlStarsId") { value(15000000) }
                    jsonPath("$[0].modeBrawlStarsName") { value("gemGrab") }
                    jsonPath("$[0].mapNames.KOREAN") { value("젬 요새") }
                }
        }
    }
