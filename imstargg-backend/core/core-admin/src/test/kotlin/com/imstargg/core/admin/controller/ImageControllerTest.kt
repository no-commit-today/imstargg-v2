package com.imstargg.core.admin.controller

import com.imstargg.CoreAdminContextTest
import com.imstargg.core.admin.application.ImageStorageService
import com.imstargg.core.admin.application.ImageTargetFixture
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
        private lateinit var imageStorageService: ImageStorageService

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
        fun `프레스티지 네온사인은 기존 이미지 등록부에 브롤러당 한 장 저장한다`() {
            val id = 16000075L
            brawlerJpaRepository.save(BrawlerEntity(brawlStarsId = id, rarity = BrawlerRarity.EPIC, role = BrawlerRole.ASSASSIN))
            val type = "BRAWLER_PRESTIGE_ICON"
            val webp = Base64.getDecoder().decode("UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==")

            mockMvc.get("/images/unregistered?type=$type").andExpect {
                status { isOk() }
                jsonPath("$.unregisteredBrawlStarsIds[0]") { value(id.toInt()) }
            }
            repeat(2) {
                mockMvc
                    .multipart(HttpMethod.PUT, "/images/$type/$id") {
                        file(MockMultipartFile("file", "Mico@4x.webp", "image/webp", webp))
                    }.andExpect { status { isOk() } }
            }

            val images = imageJpaRepository.findAllByTypeIn(listOf(BrawlStarsImageType.valueOf(type)))
            assertThat(images.map { it.storedName }).containsExactly("brawler/prestige/$id.webp")
            mockMvc.get("/images/unregistered?type=$type").andExpect {
                status { isOk() }
                jsonPath("$.registeredCount") { value(1) }
                jsonPath("$.unregisteredBrawlStarsIds") { isEmpty() }
            }
            mockMvc.get("/images?type=$type").andExpect {
                status { isOk() }
                jsonPath("$[0].imageUrl") { value("http://localhost:4566/imstargg-images-local/brawler/prestige/$id.webp") }
            }
        }

        @Test
        fun `삭제된 브롤러와 배경 PNG는 프레스티지 네온사인으로 등록하지 않는다`() {
            brawlerJpaRepository.save(
                BrawlerEntity(brawlStarsId = 16000075L, rarity = BrawlerRarity.EPIC, role = BrawlerRole.ASSASSIN)
                    .apply { delete(Clock.systemUTC()) },
            )
            brawlerJpaRepository.save(
                BrawlerEntity(brawlStarsId = 16000076L, rarity = BrawlerRarity.EPIC, role = BrawlerRole.ASSASSIN),
            )
            val webp = Base64.getDecoder().decode("UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==")
            mockMvc
                .multipart(HttpMethod.PUT, "/images/BRAWLER_PRESTIGE_ICON/16000075") {
                    file(MockMultipartFile("file", "Mico@4x.webp", "image/webp", webp))
                }.andExpect { status { isNotFound() } }
            mockMvc
                .multipart(HttpMethod.PUT, "/images/BRAWLER_PRESTIGE_ICON/16000076") {
                    file(MockMultipartFile("file", "badge.png", "image/png", byteArrayOf(1, 2, 3)))
                }.andExpect { status { isBadRequest() } }
            verify(exactly = 0) { imageStorageService.upload(any(), any(), any()) }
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
            verify { imageStorageService.upload("event/map/15000001.webp", capture(uploaded), "image/webp") }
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
            imageJpaRepository.save(BrawlStarsImageEntity(BrawlStarsImageType.BATTLE_EVENT_MAP, 15000001, "event/map/15000001.webp"))

            // when & then
            mockMvc
                .get("/images/unregistered") { param("type", "BATTLE_EVENT_MAP") }
                .andExpect {
                    status { isOk() }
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
            verify(exactly = 0) { imageStorageService.upload(any(), any(), any()) }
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
                BrawlStarsImageEntity(BrawlStarsImageType.PLAYER_ICON, 28000001L, "player/icon/28000001.png"),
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
                BrawlStarsImageEntity(BrawlStarsImageType.PLAYER_ICON, 28000002L, "player/icon/28000002.png"),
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
