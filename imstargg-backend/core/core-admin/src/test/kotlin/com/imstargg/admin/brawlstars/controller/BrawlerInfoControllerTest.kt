package com.imstargg.admin.brawlstars.controller

import com.imstargg.CoreAdminContextTest
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerInfoJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BrawlerInfoEntityFixture.Companion.aBrawlerInfoEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.test.json.JsonCompareMode
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.put
import java.time.Clock

@AutoConfigureMockMvc
class BrawlerInfoControllerTest
    @Autowired
    constructor(
        private val mockMvc: MockMvc,
        private val brawlerJpaRepository: BrawlerJpaRepository,
        private val brawlerInfoJpaRepository: BrawlerInfoJpaRepository,
        private val clock: Clock,
        private val cleanUp: CleanUp,
    ) : CoreAdminContextTest() {
        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        private fun saveBrawler(brawlStarsId: Long): BrawlerEntity =
            brawlerJpaRepository.save(BrawlerEntity(brawlStarsId = brawlStarsId, rarity = BrawlerRarity.EPIC, role = BrawlerRole.SUPPORT))

        /** 겉의 네 키만 든 문서. 값은 JSON 조각이고, null 이면 그 키를 뺀다. */
        private fun outer(
            brawlStarsId: String? = "16000061",
            documentVersion: String? = "1",
            gameVersion: String? = "\"70.648\"",
            level: String? = "11",
        ): String =
            listOfNotNull(
                brawlStarsId?.let { "\"brawlStarsId\":$it" },
                documentVersion?.let { "\"documentVersion\":$it" },
                gameVersion?.let { "\"gameVersion\":$it" },
                level?.let { "\"level\":$it" },
            ).joinToString(separator = ",", prefix = "{", postfix = "}")

        private fun putInfo(
            brawlStarsId: Long,
            body: String,
        ) = mockMvc.put("/brawlers/$brawlStarsId/info") {
            contentType = MediaType.APPLICATION_JSON
            content = body
        }

        private fun assertBadRequest(body: String) {
            putInfo(16000061L, body).andExpect { status { isBadRequest() } }
            assertThat(brawlerInfoJpaRepository.count()).`as`(body).isZero()
        }

        private val document =
            """
            {
              "brawlStarsId": 16000061,
              "documentVersion": 1,
              "gameVersion": "70.648",
              "level": 11,
              "description": {
                "segments": {
                  "ko": [{"text": "이상하고 오싹한 것들을 좋아하는 거스"}],
                  "en": [{"text": "Gus looks so much like a ghost child"}]
                }
              },
              "health": "3200",
              "ratio": 0.5,
              "hyperCharge": null,
              "figures": [[[1, 2], [3]], [["가", null, 0.25]]]
            }
            """.trimIndent()

        @Test
        fun `올린 문서가 그대로 내려온다`() {
            // given
            saveBrawler(16000061L)

            // when
            putInfo(16000061L, document).andExpect {
                status { isOk() }
                content { string("") }
            }

            // then
            mockMvc.get("/brawlers/16000061/info").andExpect {
                status { isOk() }
                content { json(document, JsonCompareMode.STRICT) }
            }
        }

        @Test
        fun `다시 올리면 문서가 통째로 바뀌고 행은 하나다`() {
            // given
            saveBrawler(16000061L)
            putInfo(16000061L, document).andExpect { status { isOk() } }
            val replaced = outer(documentVersion = "2", gameVersion = "\"70.700\"")

            // when
            putInfo(16000061L, replaced).andExpect { status { isOk() } }

            // then
            mockMvc.get("/brawlers/16000061/info").andExpect {
                status { isOk() }
                content { json(replaced, JsonCompareMode.STRICT) }
                jsonPath("$.description") { doesNotExist() }
            }
            assertThat(brawlerInfoJpaRepository.count()).isEqualTo(1L)
            val row = brawlerInfoJpaRepository.findByBrawlerBrawlStarsId(16000061L)!!
            assertThat(row.documentVersion).isEqualTo(2)
            assertThat(row.gameVersion).isEqualTo("70.700")
        }

        @Test
        fun `등록되지 않은 브롤러의 문서는 404 다`() {
            putInfo(16000061L, document).andExpect { status { isNotFound() } }

            assertThat(brawlerInfoJpaRepository.count()).isZero()
        }

        @Test
        fun `삭제 표시된 브롤러의 문서도 받는다`() {
            // given
            val brawler = BrawlerEntity(brawlStarsId = 16000061L, rarity = BrawlerRarity.EPIC, role = BrawlerRole.SUPPORT)
            brawler.delete(clock)
            brawlerJpaRepository.save(brawler)

            // when
            putInfo(16000061L, document).andExpect { status { isOk() } }

            // then
            mockMvc.get("/brawlers/16000061/info").andExpect {
                status { isOk() }
                content { json(document, JsonCompareMode.STRICT) }
            }
        }

        @Test
        fun `겉의 id 가 주소와 다르면 400 이다`() {
            saveBrawler(16000061L)
            saveBrawler(16000062L)

            assertBadRequest(outer(brawlStarsId = "16000062"))
            assertBadRequest(outer(brawlStarsId = null))
            assertBadRequest(outer(brawlStarsId = "\"16000061\""))
            assertBadRequest(outer(brawlStarsId = "16000061.0"))
        }

        @Test
        fun `documentVersion 이 없거나 정수가 아니면 400 이다`() {
            saveBrawler(16000061L)

            assertBadRequest(outer(documentVersion = null))
            assertBadRequest(outer(documentVersion = "null"))
            assertBadRequest(outer(documentVersion = "\"1\""))
            assertBadRequest(outer(documentVersion = "1.5"))
            assertBadRequest(outer(documentVersion = "2147483648"))
        }

        @Test
        fun `gameVersion 이 없거나 빈 글이면 400 이다`() {
            saveBrawler(16000061L)

            assertBadRequest(outer(gameVersion = null))
            assertBadRequest(outer(gameVersion = "null"))
            assertBadRequest(outer(gameVersion = "\"\""))
            assertBadRequest(outer(gameVersion = "\"   \""))
            assertBadRequest(outer(gameVersion = "70.648"))
            assertBadRequest(outer(gameVersion = "\"${"7".repeat(46)}\""))
        }

        @Test
        fun `level 이 없으면 400 이다`() {
            saveBrawler(16000061L)

            assertBadRequest(outer(level = null))
            assertBadRequest(outer(level = "null"))
        }

        @Test
        fun `본문이 객체가 아니면 400 이다`() {
            saveBrawler(16000061L)

            assertBadRequest("[]")
            assertBadRequest("\"x\"")
        }

        @Test
        fun `문서가 없는 브롤러의 조회는 404 다`() {
            saveBrawler(16000061L)

            mockMvc.get("/brawlers/16000061/info").andExpect { status { isNotFound() } }
            mockMvc.get("/brawlers/16000099/info").andExpect { status { isNotFound() } }
        }

        @Test
        fun `목록은 문서가 있는 브롤러의 id 와 판과 게임 버전을 id 순으로 준다`() {
            // given
            saveBrawler(16000001L)
            brawlerInfoJpaRepository.save(
                aBrawlerInfoEntity()
                    .withBrawlerBrawlStarsId(16000061L)
                    .withDocumentVersion(1)
                    .withGameVersion("70.648")
                    .build(),
            )
            brawlerInfoJpaRepository.save(
                aBrawlerInfoEntity()
                    .withBrawlerBrawlStarsId(16000044L)
                    .withDocumentVersion(2)
                    .withGameVersion("70.600")
                    .build(),
            )

            // when & then
            mockMvc.get("/brawler-infos").andExpect {
                status { isOk() }
                content {
                    json(
                        """
                        [
                          {"brawlStarsId": 16000044, "documentVersion": 2, "gameVersion": "70.600"},
                          {"brawlStarsId": 16000061, "documentVersion": 1, "gameVersion": "70.648"}
                        ]
                        """.trimIndent(),
                        JsonCompareMode.STRICT,
                    )
                }
            }
        }
    }
