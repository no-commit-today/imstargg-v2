package com.imstargg.admin.brawlstars.controller

import com.imstargg.CoreAdminContextTest
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.post
import java.time.Instant

@AutoConfigureMockMvc
class MaintenanceControllerTest
    @Autowired
    constructor(
        private val mockMvc: MockMvc,
        private val maintenanceJpaRepository: BrawlStarsApiMaintenanceJpaRepository,
        private val cleanUp: CleanUp,
    ) : CoreAdminContextTest() {
        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        @Test
        fun `점검 등록은 저장한 점검을 응답 필드로 돌려준다`() {
            mockMvc
                .post("/maintenances") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"startTime":"2026-12-10T01:00:00Z","endTime":"2026-12-10T03:00:00Z"}"""
                }.andExpect {
                    status { isOk() }
                    jsonPath("$.id") { isNumber() }
                    jsonPath("$.startTime") { value("2026-12-10T01:00:00Z") }
                    jsonPath("$.endTime") { value("2026-12-10T03:00:00Z") }
                }

            val saved = maintenanceJpaRepository.findAll().single()
            assertThat(saved.startTime).isEqualTo(Instant.parse("2026-12-10T01:00:00Z"))
            assertThat(saved.endTime).isEqualTo(Instant.parse("2026-12-10T03:00:00Z"))
        }
    }
