package com.imstargg.admin.brawlstars.application

import com.imstargg.CoreAdminContextTest
import com.imstargg.admin.brawlstars.domain.ImageUpload
import com.imstargg.admin.brawlstars.implement.ImageStorage
import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.MessageType
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventModeJpaRepository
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

class BattleEventServiceTest
    @Autowired
    constructor(
        private val sut: BattleEventService,
        private val battleEventJpaRepository: BattleEventJpaRepository,
        private val battleEventModeJpaRepository: BattleEventModeJpaRepository,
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
        fun `이벤트 등록 시 맵 이름이 함께 저장된다`() {
            // when
            sut.registerEvent(
                brawlStarsId = 15000000L,
                modeBrawlStarsId = null,
                mapName = "Gem Fort",
                mapNames = mapOf(Language.KOREAN to "젬 요새", Language.ENGLISH to "Gem Fort"),
            )

            // then
            assertThat(battleEventJpaRepository.findAll().toList().map { it.brawlStarsId }).contains(15000000L)
            val names =
                messageJpaRepository
                    .findAllByTypeAndBrawlStarsIdIn(MessageType.BATTLE_EVENT_NAME, listOf(15000000L))
                    .associate { it.lang to it.content }
            assertThat(names)
                .containsExactlyInAnyOrderEntriesOf(
                    mapOf(Language.KOREAN to "젬 요새", Language.ENGLISH to "Gem Fort"),
                )
        }

        @Test
        fun `이벤트 모드 등록 시 이름이 함께 저장된다`() {
            // when
            sut.registerMode(
                brawlStarsId = 48000000L,
                brawlStarsName = "gemGrab",
                messages = mapOf(Language.KOREAN to "젬 그랩", Language.ENGLISH to "Gem Grab"),
            )

            // then
            assertThat(battleEventModeJpaRepository.findByBrawlStarsId(48000000L)).isNotNull
            val names =
                messageJpaRepository
                    .findAllByTypeAndBrawlStarsIdIn(MessageType.BATTLE_EVENT_MODE_NAME, listOf(48000000L))
                    .associate { it.lang to it.content }
            assertThat(names)
                .containsExactlyInAnyOrderEntriesOf(
                    mapOf(Language.KOREAN to "젬 그랩", Language.ENGLISH to "Gem Grab"),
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
            sut.uploadModeImage(48000000L, image())

            // then
            assertThat(transactionActiveDuringUpload).isFalse()
            assertThat(imageJpaRepository.findAll().map { it.type to it.storedName })
                .containsExactly(BrawlStarsImageType.BATTLE_EVENT_MODE_ICON to "event/mode/icon/48000000.png")
        }

        private fun image() =
            ImageUpload(
                inputStream = byteArrayOf(1, 2, 3).inputStream(),
                contentType = "image/png",
                ext = "png",
            )
    }
