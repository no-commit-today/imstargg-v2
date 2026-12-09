package com.imstargg.admin.brawlstars.controller

import com.imstargg.CoreAdminContextTest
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
class GearControllerTest
    @Autowired
    constructor(
        private val mockMvc: MockMvc,
        private val cleanUp: CleanUp,
    ) : CoreAdminContextTest() {
        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        @Test
        fun `기어 등록 요청은 messages 로 이름을 받는다`() {
            // when
            mockMvc
                .post("/gears") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"brawlStarsId":62000000,"rarity":"EPIC","messages":{"KOREAN":"속도"}}"""
                }.andExpect { status { isOk() } }

            // then
            mockMvc
                .get("/gears")
                .andExpect {
                    status { isOk() }
                    jsonPath("$[0].brawlStarsId") { value(62000000) }
                    jsonPath("$[0].names.KOREAN") { value("속도") }
                }
        }
    }
