package com.imstargg.admin.brawlstars.controller

import com.imstargg.CoreAdminContextTest
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionEventModeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventModeJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put

@AutoConfigureMockMvc
class BattleEventModeControllerTest
    @Autowired
    constructor(
        private val mockMvc: MockMvc,
        private val battleEventModeJpaRepository: BattleEventModeJpaRepository,
        private val collectionEventModeJpaRepository: CollectionEventModeJpaRepository,
        private val cleanUp: CleanUp,
    ) : CoreAdminContextTest() {
        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        @Test
        fun `모드 목록에 통계 수집 유형을 붙인다`() {
            // given
            battleEventModeJpaRepository.save(BattleEventModeEntity(brawlStarsId = 0L, brawlStarsName = "gemGrab"))
            battleEventModeJpaRepository.save(BattleEventModeEntity(brawlStarsId = 6L, brawlStarsName = "soloShowdown"))
            battleEventModeJpaRepository.save(BattleEventModeEntity(brawlStarsId = 24L, brawlStarsName = "duels"))
            collectionEventModeJpaRepository.save(CollectionEventModeEntity(0L, CollectionEventModeType.RESULT_3VS3))
            collectionEventModeJpaRepository.save(CollectionEventModeEntity(6L, CollectionEventModeType.SOLO_SHOWDOWN))

            // when & then
            mockMvc
                .get("/event-modes")
                .andExpect {
                    status { isOk() }
                    jsonPath("$[?(@.brawlStarsId==0)].collectionType") { value("RESULT_3VS3") }
                    jsonPath("$[?(@.brawlStarsId==6)].collectionType") { value("SOLO_SHOWDOWN") }
                    jsonPath("$[?(@.brawlStarsId==24)].collectionType") { value(null as String?) }
                }
        }

        @Test
        fun `유형 지정 API 는 본문의 유형으로 행을 바꾼다`() {
            // given
            battleEventModeJpaRepository.save(BattleEventModeEntity(brawlStarsId = 20L, brawlStarsName = "knockout"))

            // when & then
            mockMvc
                .put("/event-modes/20/collection-type") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"type":"RESULT_3VS3"}"""
                }.andExpect { status { isOk() } }
            assertThat(collectionEventModeJpaRepository.findByEventModeBrawlStarsId(20L)?.type)
                .isEqualTo(CollectionEventModeType.RESULT_3VS3)

            mockMvc
                .put("/event-modes/20/collection-type") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"type":null}"""
                }.andExpect { status { isOk() } }
            assertThat(collectionEventModeJpaRepository.findByEventModeBrawlStarsId(20L)).isNull()
        }

        @Test
        fun `유형 지정 API 는 본문에 type 키가 없으면 400 이고 행을 그대로 둔다`() {
            // given
            battleEventModeJpaRepository.save(BattleEventModeEntity(brawlStarsId = 20L, brawlStarsName = "knockout"))
            collectionEventModeJpaRepository.save(CollectionEventModeEntity(20L, CollectionEventModeType.RESULT_3VS3))

            // when & then
            mockMvc
                .put("/event-modes/20/collection-type") {
                    contentType = MediaType.APPLICATION_JSON
                    content = "{}"
                }.andExpect { status { isBadRequest() } }
            assertThat(collectionEventModeJpaRepository.findByEventModeBrawlStarsId(20L)?.type)
                .isEqualTo(CollectionEventModeType.RESULT_3VS3)
        }

        @Test
        fun `모드 등록 요청은 messages 로 이름을 받는다`() {
            // when
            mockMvc
                .post("/event-modes") {
                    contentType = MediaType.APPLICATION_JSON
                    content = """{"brawlStarsId":48000000,"brawlStarsName":"gemGrab","messages":{"KOREAN":"젬 그랩"}}"""
                }.andExpect { status { isOk() } }

            // then
            mockMvc
                .get("/event-modes")
                .andExpect {
                    status { isOk() }
                    jsonPath("$[0].names.KOREAN") { value("젬 그랩") }
                }
        }
    }
