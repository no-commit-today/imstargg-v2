package com.imstargg.core.admin.controller

import com.imstargg.CoreAdminContextTest
import com.imstargg.core.admin.application.ImageStorageService
import com.imstargg.core.admin.application.ImageTargetFixture
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.ninjasquad.springmockk.MockkBean
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.HttpMethod
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.multipart

@AutoConfigureMockMvc
@Import(ImageTargetFixture::class)
class ImageControllerTest
    @Autowired
    constructor(
        private val mockMvc: MockMvc,
        private val imageJpaRepository: BrawlStarsImageJpaRepository,
        private val targets: ImageTargetFixture,
        private val cleanUp: CleanUp,
    ) : CoreAdminContextTest() {
        @MockkBean(relaxed = true)
        private lateinit var imageStorageService: ImageStorageService

        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        @Test
        fun `플레이어 아이콘을 올리면 행이 생긴다`() {
            // when & then
            mockMvc
                .multipart(HttpMethod.PUT, "/images/PLAYER_ICON/28000001") {
                    file(MockMultipartFile("file", "28000001.png", "image/png", byteArrayOf(1, 2, 3)))
                }.andExpect { status { isOk() } }

            val row = imageJpaRepository.findByTypeAndBrawlStarsId(BrawlStarsImageType.PLAYER_ICON, 28000001L)
            assertThat(row?.storedName).isEqualTo("player/icon/28000001.png")
        }

        @Test
        fun `클럽 배지를 올리면 배지의 키로 등록한다`() {
            // when & then
            mockMvc
                .multipart(HttpMethod.PUT, "/images/CLUB_BADGE/8000001") {
                    file(MockMultipartFile("file", "8000001.png", "image/png", byteArrayOf(1, 2, 3)))
                }.andExpect { status { isOk() } }

            val row = imageJpaRepository.findByTypeAndBrawlStarsId(BrawlStarsImageType.CLUB_BADGE, 8000001L)
            assertThat(row?.storedName).isEqualTo("club/badge/8000001.png")
        }

        @Test
        fun `확장자가 없는 파일 이름은 400 이다`() {
            // when & then
            mockMvc
                .multipart(HttpMethod.PUT, "/images/PLAYER_ICON/28000001") {
                    file(MockMultipartFile("file", "icon", "image/png", byteArrayOf(1, 2, 3)))
                }.andExpect { status { isBadRequest() } }
            assertThat(imageJpaRepository.findAll()).isEmpty()
        }

        @Test
        fun `모르는 유형은 400 이다`() {
            // when & then
            mockMvc
                .multipart(HttpMethod.PUT, "/images/NOPE/1") {
                    file(MockMultipartFile("file", "1.png", "image/png", byteArrayOf(1, 2, 3)))
                }.andExpect { status { isBadRequest() } }
        }

        @Test
        fun `등록 목록은 id 와 주소를 준다`() {
            // given
            imageJpaRepository.save(
                BrawlStarsImageEntity(BrawlStarsImageType.PLAYER_ICON, 28000001L, "player/icon/28000001.png"),
            )

            // when & then
            mockMvc
                .get("/images") { param("type", "PLAYER_ICON") }
                .andExpect {
                    status { isOk() }
                    jsonPath("$.length()") { value(1) }
                    jsonPath("$[0].brawlStarsId") { value(28000001) }
                    jsonPath("$[0].imageUrl") {
                        value("http://localhost:4566/imstargg-images-local/player/icon/28000001.png")
                    }
                }
        }

        @Test
        fun `미등록 조회는 대상 수와 등록 수와 미등록 id 를 준다`() {
            // given
            targets.player(28000001L)
            targets.player(28000002L)
            imageJpaRepository.save(
                BrawlStarsImageEntity(BrawlStarsImageType.PLAYER_ICON, 28000002L, "player/icon/28000002.png"),
            )

            // when & then
            mockMvc
                .get("/images/unregistered") { param("type", "PLAYER_ICON") }
                .andExpect {
                    status { isOk() }
                    jsonPath("$.type") { value("PLAYER_ICON") }
                    jsonPath("$.targetCount") { value(2) }
                    jsonPath("$.registeredCount") { value(1) }
                    jsonPath("$.unregisteredBrawlStarsIds.length()") { value(1) }
                    jsonPath("$.unregisteredBrawlStarsIds[0]") { value(28000001) }
                }
        }

        @Test
        fun `미등록 조회를 받지 않는 유형은 400 이다`() {
            // when & then
            mockMvc
                .get("/images/unregistered") { param("type", "GADGET") }
                .andExpect { status { isBadRequest() } }
        }

        @Test
        fun `미등록 조회에서 모르는 유형은 400 이다`() {
            // when & then
            mockMvc
                .get("/images/unregistered") { param("type", "NOPE") }
                .andExpect { status { isBadRequest() } }
        }
    }
