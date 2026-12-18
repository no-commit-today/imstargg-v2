package com.imstargg.admin.brawlstars.application

import com.imstargg.CoreAdminContextTest
import com.imstargg.admin.brawlstars.domain.ImageUpload
import com.imstargg.admin.brawlstars.implement.ImageStorage
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.assertj.core.api.Assertions.catchThrowable
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.HttpStatus
import org.springframework.transaction.support.TransactionSynchronizationManager
import org.springframework.web.server.ResponseStatusException

@AutoConfigureMockMvc
@Import(ImageTargetFixture::class)
class ImageServiceTest
    @Autowired
    constructor(
        private val sut: ImageService,
        private val imageJpaRepository: BrawlStarsImageJpaRepository,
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
        fun `올리면 유형의 키로 저장하고 행을 만든다`() {
            sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("png"))

            verify(exactly = 1) { imageStorage.upload(key = "player/icon/28000001.png", inputStream = any(), contentType = "image/png") }
            val row = imageJpaRepository.findByTypeAndBrawlStarsId(BrawlStarsImageType.PLAYER_ICON, 28000001L)
            assertThat(row?.storedName).isEqualTo("player/icon/28000001.png")
        }

        @Test
        fun `버피 상태 이미지는 아이템 id 의 buffy 키로 저장하고 행을 만든다`() {
            sut.uploadImage(type = BrawlStarsImageType.GADGET_BUFFY_STATE, brawlStarsId = 23000513L, upload = image("webp"))

            verify(exactly = 1) { imageStorage.upload(key = "gadget/buffy/23000513.webp", inputStream = any(), contentType = "image/webp") }
            val row = imageJpaRepository.findByTypeAndBrawlStarsId(BrawlStarsImageType.GADGET_BUFFY_STATE, 23000513L)
            assertThat(row?.storedName).isEqualTo("gadget/buffy/23000513.webp")
        }

        @Test
        fun `같은 id 를 다시 올리면 행이 하나로 남는다`() {
            sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("png"))
            sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("png"))

            assertThat(imageJpaRepository.findAll()).hasSize(1)
        }

        @Test
        fun `확장자가 바뀌면 옛 파일을 지운다`() {
            sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("png"))

            sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("webp"))

            verify(exactly = 1) { imageStorage.delete("player/icon/28000001.png") }
            val rows = imageJpaRepository.findAll()
            assertThat(rows.map { it.storedName }).containsExactly("player/icon/28000001.webp")
        }

        @Test
        fun `확장자가 같으면 지우지 않는다`() {
            sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("png"))
            sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("png"))

            verify(exactly = 0) { imageStorage.delete(any()) }
        }

        @Test
        fun `스토리지가 실패하면 행을 만들지 않는다`() {
            every { imageStorage.upload(key = any(), inputStream = any(), contentType = any()) } throws
                IllegalStateException("storage down")

            assertThatThrownBy { sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("png")) }
                .isInstanceOf(IllegalStateException::class.java)
            assertThat(imageJpaRepository.findAll()).isEmpty()
        }

        @Test
        fun `스토리지에 올리는 동안에는 트랜잭션이 열려 있지 않다`() {
            var transactionActiveDuringUpload: Boolean? = null
            every { imageStorage.upload(key = any(), inputStream = any(), contentType = any()) } answers {
                transactionActiveDuringUpload = TransactionSynchronizationManager.isActualTransactionActive()
            }

            sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("png"))

            assertThat(transactionActiveDuringUpload).isFalse()
        }

        @Test
        fun `행을 바꾸다 실패하면 예외를 올리고 옛 행을 남기며 올린 파일은 지우지 않는다`() {
            // given
            sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("png"))
            val tooLongExt = "x".repeat(300)

            // when
            val thrown =
                catchThrowable {
                    sut.uploadImage(
                        type = BrawlStarsImageType.PLAYER_ICON,
                        brawlStarsId = 28000001L,
                        upload = image(tooLongExt),
                    )
                }

            // then
            assertThat(thrown).isNotNull()
            verify(exactly = 1) { imageStorage.upload(key = "player/icon/28000001.$tooLongExt", inputStream = any(), contentType = any()) }
            verify(exactly = 0) { imageStorage.delete(any()) }
            val rows = imageJpaRepository.findAll()
            assertThat(rows.map { it.storedName }).containsExactly("player/icon/28000001.png")
        }

        @Test
        fun `올리는 사이 다른 요청이 같은 대상의 행을 커밋해도 유니크 충돌 없이 새 행 하나만 남는다`() {
            // given
            every { imageStorage.upload(key = "player/icon/28000001.png", inputStream = any(), contentType = any()) } answers {
                imageJpaRepository.save(
                    BrawlStarsImageEntity(
                        type = BrawlStarsImageType.PLAYER_ICON,
                        brawlStarsId = 28000001L,
                        storedName = "player/icon/28000001.webp",
                    ),
                )
            }

            // when
            sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("png"))

            // then
            val rows = imageJpaRepository.findAll()
            assertThat(rows.map { it.storedName }).containsExactly("player/icon/28000001.png")
            verify(exactly = 1) { imageStorage.delete("player/icon/28000001.webp") }
        }

        @Test
        fun `옛 파일 지우기가 실패해도 등록은 성공한다`() {
            sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("png"))
            every { imageStorage.delete(any()) } throws IllegalStateException("storage down")

            sut.uploadImage(type = BrawlStarsImageType.PLAYER_ICON, brawlStarsId = 28000001L, upload = image("webp"))

            val rows = imageJpaRepository.findAll()
            assertThat(rows.map { it.storedName }).containsExactly("player/icon/28000001.webp")
        }

        @Test
        fun `등록 목록은 그 유형만 id 순으로 준다`() {
            imageJpaRepository.save(
                BrawlStarsImageEntity(
                    type = BrawlStarsImageType.PLAYER_ICON,
                    brawlStarsId = 28000002L,
                    storedName = "player/icon/28000002.png",
                ),
            )
            imageJpaRepository.save(
                BrawlStarsImageEntity(
                    type = BrawlStarsImageType.PLAYER_ICON,
                    brawlStarsId = 28000001L,
                    storedName = "player/icon/28000001.png",
                ),
            )
            imageJpaRepository.save(
                BrawlStarsImageEntity(type = BrawlStarsImageType.GADGET, brawlStarsId = 28000001L, storedName = "gadget/28000001.webp"),
            )

            val result = sut.findAll(BrawlStarsImageType.PLAYER_ICON)

            assertThat(result.map { it.brawlStarsId }).containsExactly(28000001L, 28000002L)
            assertThat(result.first().imageUrl)
                .isEqualTo("http://localhost:4566/imstargg-images-local/player/icon/28000001.png")
        }

        @Test
        fun `플레이어 아이콘의 미등록은 네 테이블의 id 에서 등록된 것을 뺀 것이다`() {
            targets.player(28000001L)
            targets.clubMember(28000002L, clubBadgeId = 8000000L)
            targets.playerRankingItem(28000003L)
            targets.brawlerRankingItem(28000004L)
            targets.brawlerRankingItem(28000001L)
            register(BrawlStarsImageType.PLAYER_ICON, 28000003L)

            val result = sut.findUnregistered(BrawlStarsImageType.PLAYER_ICON)

            assertThat(result.targetCount).isEqualTo(4)
            assertThat(result.registeredCount).isEqualTo(1)
            assertThat(result.unregisteredBrawlStarsIds).containsExactly(28000001L, 28000002L, 28000004L)
        }

        @Test
        fun `다른 유형으로 등록된 같은 id 는 등록으로 세지 않는다`() {
            targets.player(28000001L)
            register(BrawlStarsImageType.GADGET, 28000001L)

            val result = sut.findUnregistered(BrawlStarsImageType.PLAYER_ICON)

            assertThat(result.registeredCount).isEqualTo(0)
            assertThat(result.unregisteredBrawlStarsIds).containsExactly(28000001L)
        }

        @Test
        fun `대상에 없는 id 의 등록은 세지 않는다`() {
            targets.player(28000001L)
            register(BrawlStarsImageType.PLAYER_ICON, 28000001L)
            register(BrawlStarsImageType.PLAYER_ICON, 28000999L)

            val result = sut.findUnregistered(BrawlStarsImageType.PLAYER_ICON)

            assertThat(result.targetCount).isEqualTo(1)
            assertThat(result.registeredCount).isEqualTo(1)
            assertThat(result.unregisteredBrawlStarsIds).isEmpty()
        }

        @Test
        fun `클럽 배지의 미등록은 클럽과 클럽 랭킹의 id 에서 뺀 것이다`() {
            targets.club(8000001L)
            targets.clubRankingItem(8000002L)
            targets.clubRankingItem(8000003L)
            targets.player(28000001L)
            register(BrawlStarsImageType.CLUB_BADGE, 8000002L)

            val result = sut.findUnregistered(BrawlStarsImageType.CLUB_BADGE)

            assertThat(result.targetCount).isEqualTo(3)
            assertThat(result.registeredCount).isEqualTo(1)
            assertThat(result.unregisteredBrawlStarsIds).containsExactly(8000001L, 8000003L)
        }

        @Test
        fun `브롤러 핀의 미등록은 삭제 표시된 브롤러를 포함한 전체 브롤러에서 등록된 것을 뺀 것이다`() {
            targets.brawler(16000000L)
            targets.brawler(16000001L)
            targets.brawler(16000002L, deleted = true)
            register(BrawlStarsImageType.BRAWLER_PIN, 16000001L)
            register(BrawlStarsImageType.BRAWLER_PORTRAIT, 16000000L)

            val result = sut.findUnregistered(BrawlStarsImageType.BRAWLER_PIN)

            assertThat(result.targetCount).isEqualTo(3)
            assertThat(result.registeredCount).isEqualTo(1)
            assertThat(result.unregisteredBrawlStarsIds).containsExactly(16000000L, 16000002L)
        }

        @Test
        fun `미등록 조회는 등록 대상이 아닌 유형이면 400 으로 거절한다`() {
            assertThatThrownBy { sut.findUnregistered(BrawlStarsImageType.GADGET) }
                .isInstanceOfSatisfying(ResponseStatusException::class.java) {
                    assertThat(it.statusCode).isEqualTo(HttpStatus.BAD_REQUEST)
                    assertThat(it.reason).startsWith("미등록 조회는 ").endsWith(" 유형만 받습니다.")
                }
        }

        @Test
        fun `브롤러 핀을 올리면 brawler pin 키로 저장하고 행을 만든다`() {
            sut.uploadImage(type = BrawlStarsImageType.BRAWLER_PIN, brawlStarsId = 16000094L, upload = image("webp"))

            verify(exactly = 1) { imageStorage.upload(key = "brawler/pin/16000094.webp", inputStream = any(), contentType = "image/webp") }
            val row = imageJpaRepository.findByTypeAndBrawlStarsId(BrawlStarsImageType.BRAWLER_PIN, 16000094L)
            assertThat(row?.storedName).isEqualTo("brawler/pin/16000094.webp")
        }

        private fun register(
            type: BrawlStarsImageType,
            brawlStarsId: Long,
        ) {
            imageJpaRepository.save(
                BrawlStarsImageEntity(
                    type = type,
                    brawlStarsId = brawlStarsId,
                    storedName = BrawlStarsImageEntity.storedName(type = type, brawlStarsId = brawlStarsId, ext = "png"),
                ),
            )
        }

        private fun image(ext: String) =
            ImageUpload(
                inputStream = byteArrayOf(1, 2, 3).inputStream(),
                contentType = "image/$ext",
                ext = ext,
            )
    }
