package com.imstargg.admin.brawlstars.controller

import com.imstargg.CoreAdminContextTest
import com.imstargg.admin.brawlstars.application.ImageTargetFixture
import com.imstargg.admin.brawlstars.implement.ImageStorage
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventEntityFixture.Companion.aBattleEventEntity
import com.ninjasquad.springmockk.MockkBean
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.HttpMethod
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.multipart
import java.io.InputStream
import java.time.Clock
import java.util.Base64

@AutoConfigureMockMvc
@Import(ImageTargetFixture::class)
class ImageControllerTest
    @Autowired
    constructor(
        private val mockMvc: MockMvc,
        private val imageJpaRepository: BrawlStarsImageJpaRepository,
        private val brawlerJpaRepository: BrawlerJpaRepository,
        private val battleEventJpaRepository: BattleEventJpaRepository,
        private val targets: ImageTargetFixture,
        private val cleanUp: CleanUp,
    ) : CoreAdminContextTest() {
        @MockkBean(relaxed = true)
        private lateinit var imageStorage: ImageStorage

        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        @Test
        fun `플레이어 아이콘을 올리면 행이 생긴다`() {
            mockMvc
                .multipart(HttpMethod.PUT, "/images/PLAYER_ICON/28000001") {
                    file(MockMultipartFile("file", "28000001.png", "image/png", byteArrayOf(1, 2, 3)))
                }.andExpect { status { isOk() } }

            val row = imageJpaRepository.findByTypeAndBrawlStarsId(BrawlStarsImageType.PLAYER_ICON, 28000001L)
            assertThat(row?.storedName).isEqualTo("player/icon/28000001.png")
        }

        @Test
        fun `클럽 배지를 올리면 배지의 키로 등록한다`() {
            mockMvc
                .multipart(HttpMethod.PUT, "/images/CLUB_BADGE/8000001") {
                    file(MockMultipartFile("file", "8000001.png", "image/png", byteArrayOf(1, 2, 3)))
                }.andExpect { status { isOk() } }

            val row = imageJpaRepository.findByTypeAndBrawlStarsId(BrawlStarsImageType.CLUB_BADGE, 8000001L)
            assertThat(row?.storedName).isEqualTo("club/badge/8000001.png")
        }

        @Test
        fun `기존 프레스티지 아이콘은 조회할 수 있지만 등록과 미등록 조회는 닫는다`() {
            val id = 16000075L
            val unregisteredId = 16000076L
            val type = BrawlStarsImageType.BRAWLER_PRESTIGE_ICON
            val key = "brawler/prestige/$id.webp"
            val activeIds = listOf(id, unregisteredId)
            brawlerJpaRepository.saveAll(
                activeIds.map { BrawlerEntity(brawlStarsId = it, rarity = BrawlerRarity.EPIC, role = BrawlerRole.ASSASSIN) },
            )
            imageJpaRepository.save(BrawlStarsImageEntity(type = type, brawlStarsId = id, storedName = key))

            mockMvc.get("/dashboard/summary").andExpect {
                status { isOk() }
                jsonPath("$.brawlerTotal") { value(2) }
                jsonPath("$.brawlerWithImage") { value(0) }
            }
            mockMvc.get("/images?type=$type").andExpect {
                status { isOk() }
                jsonPath("$[0].imageUrl") { value("http://localhost:4566/imstargg-images-local/$key") }
            }
            val webp = Base64.getDecoder().decode("UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==")
            for (requestedId in activeIds) {
                mockMvc
                    .multipart(HttpMethod.PUT, "/images/$type/$requestedId") {
                        file(MockMultipartFile("file", "prestige.webp", "image/webp", webp))
                    }.andExpect { status { isBadRequest() } }
            }
            mockMvc.get("/images/unregistered?type=$type").andExpect { status { isBadRequest() } }
            verify(exactly = 0) { imageStorage.upload(key = any(), inputStream = any(), contentType = any()) }
            assertThat(imageJpaRepository.findAllByTypeIn(listOf(type)).map { it.storedName }).containsExactly(key)
        }

        @ParameterizedTest
        @ValueSource(strings = ["/events/15000001/image", "/images/BATTLE_EVENT_MAP/15000001"])
        fun `등록된 이벤트의 맵을 올리면 원본 WebP를 저장하고 이벤트와 이미지 목록에 주소를 제공한다`(path: String) {
            // given
            battleEventJpaRepository.save(aBattleEventEntity().withBrawlStarsId(15000001).withMapBrawlStarsName(null).build())
            val webp = Base64.getDecoder().decode("UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==")
            mockMvc.get("/events").andExpect { jsonPath("$[0].mapImageUrl") { value(null as String?) } }

            // when
            mockMvc
                .multipart(HttpMethod.PUT, path) {
                    file(MockMultipartFile("file", "rendered.webp", "image/webp", webp))
                }.andExpect { status { isOk() } }

            // then
            val uploaded = slot<InputStream>()
            verify { imageStorage.upload(key = "event/map/15000001.webp", inputStream = capture(uploaded), contentType = "image/webp") }
            assertThat(uploaded.captured.readAllBytes()).isEqualTo(webp)
            val url = "http://localhost:4566/imstargg-images-local/event/map/15000001.webp"
            mockMvc.get("/events").andExpect { jsonPath("$[0].mapImageUrl") { value(url) } }
            mockMvc
                .get("/images") { param("type", "BATTLE_EVENT_MAP") }
                .andExpect {
                    status { isOk() }
                    jsonPath("$[0].brawlStarsId") { value(15000001) }
                    jsonPath("$[0].imageUrl") { value(url) }
                }
        }

        @Test
        fun `미등록 맵은 보관 중인 이벤트를 포함한 전체 이벤트에서 이미지를 등록한 ID를 뺀다`() {
            // given
            battleEventJpaRepository.save(aBattleEventEntity().withBrawlStarsId(15000001).build())
            val archived = aBattleEventEntity().withBrawlStarsId(15000002).build().apply { delete(Clock.systemUTC()) }
            battleEventJpaRepository.save(archived)
            imageJpaRepository.save(
                BrawlStarsImageEntity(
                    type = BrawlStarsImageType.BATTLE_EVENT_MAP,
                    brawlStarsId = 15000001,
                    storedName = "event/map/15000001.webp",
                ),
            )

            // when & then
            mockMvc
                .get("/images/unregistered") { param("type", "BATTLE_EVENT_MAP") }
                .andExpect {
                    status { isOk() }
                    jsonPath("$.type") { value("BATTLE_EVENT_MAP") }
                    jsonPath("$.targetCount") { value(2) }
                    jsonPath("$.registeredCount") { value(1) }
                    jsonPath("$.unregisteredBrawlStarsIds.length()") { value(1) }
                    jsonPath("$.unregisteredBrawlStarsIds[0]") { value(15000002) }
                }
        }

        @ParameterizedTest
        @ValueSource(strings = ["/events/15000001/image", "/images/BATTLE_EVENT_MAP/15000001"])
        fun `없는 이벤트의 맵을 올리면 저장하지 않고 404를 반환한다`(path: String) {
            mockMvc
                .multipart(HttpMethod.PUT, path) {
                    file(MockMultipartFile("file", "rendered.webp", "image/webp", byteArrayOf(1)))
                }.andExpect { status { isNotFound() } }
            verify(exactly = 0) { imageStorage.upload(key = any(), inputStream = any(), contentType = any()) }
            assertThat(imageJpaRepository.findAll()).isEmpty()
        }

        @Test
        fun `확장자가 없는 파일 이름은 400 이다`() {
            mockMvc
                .multipart(HttpMethod.PUT, "/images/PLAYER_ICON/28000001") {
                    file(MockMultipartFile("file", "icon", "image/png", byteArrayOf(1, 2, 3)))
                }.andExpect { status { isBadRequest() } }
            assertThat(imageJpaRepository.findAll()).isEmpty()
        }

        @Test
        fun `모르는 유형은 400 이다`() {
            mockMvc
                .multipart(HttpMethod.PUT, "/images/NOPE/1") {
                    file(MockMultipartFile("file", "1.png", "image/png", byteArrayOf(1, 2, 3)))
                }.andExpect { status { isBadRequest() } }
        }

        @Test
        fun `등록 목록은 id 와 주소를 준다`() {
            imageJpaRepository.save(
                BrawlStarsImageEntity(
                    type = BrawlStarsImageType.PLAYER_ICON,
                    brawlStarsId = 28000001L,
                    storedName = "player/icon/28000001.png",
                ),
            )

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
            targets.player(28000001L)
            targets.player(28000002L)
            imageJpaRepository.save(
                BrawlStarsImageEntity(
                    type = BrawlStarsImageType.PLAYER_ICON,
                    brawlStarsId = 28000002L,
                    storedName = "player/icon/28000002.png",
                ),
            )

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
        fun `브롤러 핀의 미등록 조회는 브롤러 전체를 대상으로 한다`() {
            targets.brawler(16000000L)
            targets.brawler(16000001L)
            imageJpaRepository.save(
                BrawlStarsImageEntity(
                    type = BrawlStarsImageType.BRAWLER_PIN,
                    brawlStarsId = 16000001L,
                    storedName = "brawler/pin/16000001.webp",
                ),
            )

            mockMvc
                .get("/images/unregistered") { param("type", "BRAWLER_PIN") }
                .andExpect {
                    status { isOk() }
                    jsonPath("$.type") { value("BRAWLER_PIN") }
                    jsonPath("$.targetCount") { value(2) }
                    jsonPath("$.registeredCount") { value(1) }
                    jsonPath("$.unregisteredBrawlStarsIds.length()") { value(1) }
                    jsonPath("$.unregisteredBrawlStarsIds[0]") { value(16000000) }
                }
        }

        @Test
        fun `미등록 조회를 받지 않는 유형은 400 이다`() {
            mockMvc
                .get("/images/unregistered") { param("type", "GADGET") }
                .andExpect { status { isBadRequest() } }
        }

        @Test
        fun `미등록 조회에서 모르는 유형은 400 이다`() {
            mockMvc
                .get("/images/unregistered") { param("type", "NOPE") }
                .andExpect { status { isBadRequest() } }
        }
    }
