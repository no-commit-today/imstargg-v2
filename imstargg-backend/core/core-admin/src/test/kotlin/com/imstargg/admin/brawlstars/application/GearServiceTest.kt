package com.imstargg.admin.brawlstars.application

import com.imstargg.CoreAdminContextTest
import com.imstargg.admin.brawlstars.domain.ImageUpload
import com.imstargg.admin.brawlstars.implement.ImageStorage
import com.imstargg.core.enums.GearRarity
import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.MessageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.GearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.MessageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.transaction.support.TransactionSynchronizationManager

class GearServiceTest
    @Autowired
    constructor(
        private val sut: GearService,
        private val gearJpaRepository: GearJpaRepository,
        private val messageJpaRepository: MessageJpaRepository,
        private val imageJpaRepository: BrawlStarsImageJpaRepository,
        private val cleanUp: CleanUp,
    ) : CoreAdminContextTest() {
        @MockkBean(relaxed = true)
        private lateinit var imageStorage: ImageStorage

        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        @Test
        fun `기어 등록 시 이름이 함께 저장된다`() {
            // when
            sut.registerGear(
                brawlStarsId = 62000000L,
                rarity = GearRarity.SUPER_RARE,
                messages = mapOf(Language.KOREAN to "속도", Language.ENGLISH to "Speed"),
            )

            // then
            assertThat(gearJpaRepository.findAll().map { it.brawlStarsId }).contains(62000000L)
            val names =
                messageJpaRepository
                    .findAllByTypeAndBrawlStarsIdIn(MessageType.GEAR_NAME, listOf(62000000L))
                    .associate { it.lang to it.content }
            assertThat(names)
                .containsExactlyInAnyOrderEntriesOf(
                    mapOf(Language.KOREAN to "속도", Language.ENGLISH to "Speed"),
                )
        }

        @Test
        fun `이미지를 올리는 동안에는 트랜잭션이 열려 있지 않고 올린 뒤 행을 만든다`() {
            // given
            var transactionActiveDuringUpload: Boolean? = null
            every { imageStorage.upload(key = any(), inputStream = any(), contentType = any()) } answers {
                transactionActiveDuringUpload = TransactionSynchronizationManager.isActualTransactionActive()
            }

            // when
            sut.uploadGearImage(62000000L, image())

            // then
            assertThat(transactionActiveDuringUpload).isFalse()
            assertThat(imageJpaRepository.findAll().map { it.type to it.storedName })
                .containsExactly(BrawlStarsImageType.GEAR to "gear/62000000.png")
        }

        private fun image() =
            ImageUpload(
                inputStream = byteArrayOf(1, 2, 3).inputStream(),
                contentType = "image/png",
                ext = "png",
            )
    }
