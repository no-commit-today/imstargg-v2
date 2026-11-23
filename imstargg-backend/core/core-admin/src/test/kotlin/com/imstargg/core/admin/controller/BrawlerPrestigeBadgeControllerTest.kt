package com.imstargg.core.admin.controller

import com.imstargg.CoreAdminContextTest
import com.imstargg.core.admin.application.ImageStorageService
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import io.mockk.justRun
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.HttpMethod
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.multipart
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.time.Clock
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import javax.imageio.ImageIO

@AutoConfigureMockMvc
class BrawlerPrestigeBadgeControllerTest
    @Autowired
    constructor(
        private val mockMvc: MockMvc,
        private val brawlers: BrawlerJpaRepository,
        private val images: BrawlStarsImageJpaRepository,
        private val cleanUp: CleanUp,
    ) : CoreAdminContextTest() {
        @MockkBean(relaxed = true)
        private lateinit var storage: ImageStorageService

        private val path = "/brawler-prestige-badges"
        private val png = image("png")

        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        @Test
        fun `원본 PNG를 저장하며 재등록은 명시적인 교체만 허용한다`() {
            brawlers.save(brawler(16000001))
            val key = "brawler/prestige/16000001/0.png"
            val replacement = image("png", rgb = 0x00FF00)
            put("16000001/0").andExpect { status { isOk() } }
            put("16000001/0", replacement).andExpect { status { isNoContent() } }
            assertThat(images.findByTypeAndBrawlStarsId(BrawlStarsImageType.BRAWLER_PRESTIGE_BADGE_TIER_0, 16000001)?.storedName)
                .isEqualTo(key)
            val uploaded = slot<InputStream>()
            verify(exactly = 1) { storage.upload(key, capture(uploaded), "image/png") }
            assertThat(uploaded.captured.readAllBytes()).isEqualTo(png)
            put("16000001/0?overwrite=true", replacement).andExpect { status { isOk() } }
            val uploads = mutableListOf<InputStream>()
            verify(exactly = 2) { storage.upload(key, capture(uploads), "image/png") }
            assertThat(uploads.last().readAllBytes()).isEqualTo(replacement)
            mockMvc.get(path).andExpect {
                status { isOk() }
                jsonPath("$.length()") { value(1) }
                jsonPath("$[0].brawlStarsId") { value(16000001) }
                jsonPath("$[0].badgeTier") { value(0) }
                jsonPath("$[0].imageUrl") { value("http://localhost:4566/imstargg-images-local/$key") }
            }
        }

        @Test
        fun `공용 이미지 등록 경로는 프레스티지 배지의 전용 검증을 우회할 수 없다`() {
            brawlers.save(brawler(16000001))
            mockMvc
                .multipart(HttpMethod.PUT, "/images/BRAWLER_PRESTIGE_BADGE_TIER_4/16000001") {
                    file(MockMultipartFile("file", "badge.png", "image/png", png))
                }.andExpect { status { isBadRequest() } }
            verify(exactly = 0) { storage.upload(any(), any(), any()) }
        }

        @Test
        fun `미등록 목록에 새 브롤러의 14단계와 기존 브롤러의 빠진 단계만 순서대로 나타난다`() {
            brawlers.save(brawler(16000002))
            put("16000002/13").andExpect { status { isOk() } }
            brawlers.save(brawler(16000001))
            brawlers.save(brawler(16000003).apply { delete(Clock.systemUTC()) })
            put("16000002/0").andExpect { status { isOk() } }
            mockMvc.get("$path/unregistered").andExpect {
                status { isOk() }
                jsonPath("$.targetCount") { value(28) }
                jsonPath("$.registeredCount") { value(2) }
                jsonPath("$.missing.length()") { value(26) }
                jsonPath("$.missing[0].brawlStarsId") { value(16000001) }
                jsonPath("$.missing[0].badgeTier") { value(0) }
                jsonPath("$.missing[13].badgeTier") { value(13) }
                jsonPath("$.missing[14].brawlStarsId") { value(16000002) }
                jsonPath("$.missing[14].badgeTier") { value(1) }
                jsonPath("$.missing[25].badgeTier") { value(12) }
            }
            mockMvc.get(path) { param("brawlStarsId", "16000001") }.andExpect { jsonPath("$.length()") { value(0) } }
            mockMvc.get(path) { param("brawlStarsId", "16000002") }.andExpect {
                jsonPath("$[0].badgeTier") { value(0) }
                jsonPath("$[1].badgeTier") { value(13) }
            }
        }

        @Test
        fun `잘못된 단계와 미등록 또는 삭제된 브롤러를 거절한다`() {
            brawlers.save(brawler(16000001))
            brawlers.save(brawler(16000002).apply { delete(Clock.systemUTC()) })
            mockMvc.get("/brawlers/16000001").andExpect { jsonPath("$.deletedAt") { isEmpty() } }
            mockMvc.get("/brawlers/16000002").andExpect { jsonPath("$.deletedAt") { isString() } }
            for (tier in listOf(-1, 14)) {
                put("16000001/$tier").andExpect { status { isBadRequest() } }
            }
            for (id in listOf(16000002, 16000003)) {
                put("$id/0").andExpect { status { isNotFound() } }
            }
            verify(exactly = 0) { storage.upload(any(), any(), any()) }
        }

        @Test
        fun `PNG로 위장한 다른 형식과 손상되거나 잘린 PNG를 거절한다`() {
            brawlers.save(brawler(16000001))
            val badChecksum = png.clone().apply { this[lastIndex] = (last() + 1).toByte() }
            for (bytes in listOf(image("gif"), byteArrayOf(), png.copyOf(png.size - 12), badChecksum)) {
                put("16000001/1", bytes).andExpect { status { isBadRequest() } }
            }
            verify(exactly = 0) { storage.upload(any(), any(), any()) }
            mockMvc.get(path).andExpect { jsonPath("$.length()") { value(0) } }
        }

        @Test
        fun `저장 실패 후에도 미등록 상태로 남아 다시 올릴 수 있다`() {
            brawlers.save(brawler(16000001))
            every { storage.upload(any(), any(), any()) } throws IOException("스토리지 장애")
            assertThatThrownBy { put("16000001/2") }.isInstanceOf(IOException::class.java)
            mockMvc.get("$path/unregistered").andExpect { jsonPath("$.registeredCount") { value(0) } }
            justRun { storage.upload(any(), any(), any()) }
            put("16000001/2").andExpect { status { isOk() } }
            mockMvc.get("$path/unregistered").andExpect { jsonPath("$.registeredCount") { value(1) } }
        }

        @Test
        fun `같은 배지를 동시에 등록해도 원본을 한 번만 올린다`() {
            brawlers.save(brawler(16000001))
            val ready = CountDownLatch(2)
            Executors.newVirtualThreadPerTaskExecutor().use { pool ->
                val requests =
                    List(2) {
                        pool.submit<Int> {
                            ready.countDown()
                            check(ready.await(5, TimeUnit.SECONDS))
                            put("16000001/3").andReturn().response.status
                        }
                    }
                assertThat(requests.map { it.get(10, TimeUnit.SECONDS) }).containsExactlyInAnyOrder(200, 204)
            }
            verify(exactly = 1) { storage.upload("brawler/prestige/16000001/3.png", any(), "image/png") }
            mockMvc.get(path).andExpect { jsonPath("$.length()") { value(1) } }
        }

        private fun brawler(id: Long) = BrawlerEntity(brawlStarsId = id, rarity = BrawlerRarity.MYTHIC, role = BrawlerRole.DAMAGE_DEALER)

        private fun put(
            suffix: String,
            bytes: ByteArray = png,
        ) = mockMvc.multipart(HttpMethod.PUT, "$path/$suffix") {
            file(MockMultipartFile("file", "badge.png", "image/png", bytes))
        }

        private fun image(
            format: String,
            rgb: Int = 0,
        ): ByteArray =
            ByteArrayOutputStream().use {
                val image = BufferedImage(1, 1, BufferedImage.TYPE_INT_RGB).apply { setRGB(0, 0, rgb) }
                ImageIO.write(image, format, it)
                it.toByteArray()
            }
    }
