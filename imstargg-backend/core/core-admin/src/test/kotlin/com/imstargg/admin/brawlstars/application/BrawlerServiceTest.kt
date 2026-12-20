package com.imstargg.admin.brawlstars.application

import com.imstargg.CoreAdminContextTest
import com.imstargg.admin.brawlstars.domain.ImageUpload
import com.imstargg.admin.brawlstars.implement.ImageStorage
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.BuffyType
import com.imstargg.core.enums.Language
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.MessageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerGearEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerGearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.GadgetJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.HyperChargeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.StarPowerJpaRepository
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

class BrawlerServiceTest
    @Autowired
    constructor(
        private val sut: BrawlerService,
        private val brawlerJpaRepository: BrawlerJpaRepository,
        private val brawlerGearJpaRepository: BrawlerGearJpaRepository,
        private val starPowerJpaRepository: StarPowerJpaRepository,
        private val gadgetJpaRepository: GadgetJpaRepository,
        private val hyperChargeJpaRepository: HyperChargeJpaRepository,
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
        fun `브롤러 등록 시 이름과 기어가 함께 저장된다`() {
            // when
            sut.registerBrawler(
                brawlStarsId = 16000000L,
                rarity = BrawlerRarity.MYTHIC,
                role = BrawlerRole.DAMAGE_DEALER,
                messages = mapOf(Language.KOREAN to "셸리", Language.ENGLISH to "Shelly"),
                gearBrawlStarsIds = setOf(62000000L, 62000001L),
            )

            // then
            assertThat(brawlerJpaRepository.findByBrawlStarsId(16000000L)).isNotNull
            val names =
                messageJpaRepository
                    .findAllByTypeAndBrawlStarsIdIn(MessageType.BRAWLER_NAME, listOf(16000000L))
                    .associate { it.lang to it.content }
            assertThat(names)
                .containsExactlyInAnyOrderEntriesOf(
                    mapOf(Language.KOREAN to "셸리", Language.ENGLISH to "Shelly"),
                )
            val gearIds =
                brawlerGearJpaRepository.findAllByBrawlerBrawlStarsId(16000000L).map { it.gearBrawlStarsId }
            assertThat(gearIds).containsExactlyInAnyOrder(62000000L, 62000001L)
        }

        @Test
        fun `스타파워 등록 시 이름이 함께 저장된다`() {
            // when
            sut.registerStarPower(
                brawlerBrawlStarsId = 16000000L,
                brawlStarsId = 23000100L,
                messages = mapOf(Language.KOREAN to "조개 충격", Language.ENGLISH to "Shell Shock"),
            )

            // then
            assertThat(starPowerJpaRepository.findAllByBrawlerBrawlStarsIdAndDeletedAtIsNull(16000000L)).hasSize(1)
            val names =
                messageJpaRepository
                    .findAllByTypeAndBrawlStarsIdIn(MessageType.STAR_POWER_NAME, listOf(23000100L))
                    .associate { it.lang to it.content }
            assertThat(names)
                .containsExactlyInAnyOrderEntriesOf(
                    mapOf(Language.KOREAN to "조개 충격", Language.ENGLISH to "Shell Shock"),
                )
        }

        @Test
        fun `가젯과 하이퍼차지 등록 시 이름이 함께 저장된다`() {
            // when
            sut.registerGadget(
                brawlerBrawlStarsId = 16000000L,
                brawlStarsId = 23000200L,
                messages = mapOf(Language.KOREAN to "빠른 장전"),
            )
            sut.registerHyperCharge(
                brawlerBrawlStarsId = 16000000L,
                brawlStarsId = 23000300L,
                messages = mapOf(Language.ENGLISH to "Supercharged"),
            )

            // then
            assertThat(gadgetJpaRepository.findAllByBrawlerBrawlStarsIdAndDeletedAtIsNull(16000000L)).hasSize(1)
            assertThat(hyperChargeJpaRepository.findAllByBrawlerBrawlStarsIdAndDeletedAtIsNull(16000000L)).hasSize(1)
            val gadgetNames =
                messageJpaRepository
                    .findAllByTypeAndBrawlStarsIdIn(MessageType.GADGET_NAME, listOf(23000200L))
                    .associate { it.lang to it.content }
            assertThat(gadgetNames).containsExactlyInAnyOrderEntriesOf(mapOf(Language.KOREAN to "빠른 장전"))
            val hyperChargeNames =
                messageJpaRepository
                    .findAllByTypeAndBrawlStarsIdIn(MessageType.HYPER_CHARGE_NAME, listOf(23000300L))
                    .associate { it.lang to it.content }
            assertThat(hyperChargeNames).containsExactlyInAnyOrderEntriesOf(mapOf(Language.ENGLISH to "Supercharged"))
        }

        @Test
        fun `이름 없이 스타파워를 등록하면 메시지가 저장되지 않는다`() {
            // when
            sut.registerStarPower(brawlerBrawlStarsId = 16000000L, brawlStarsId = 23000400L, messages = emptyMap())

            // then
            assertThat(starPowerJpaRepository.findAllByBrawlerBrawlStarsIdAndDeletedAtIsNull(16000000L)).hasSize(1)
            assertThat(
                messageJpaRepository.findAllByTypeAndBrawlStarsIdIn(MessageType.STAR_POWER_NAME, listOf(23000400L)),
            ).isEmpty()
        }

        @Test
        fun `기어 연결을 해제하면 행을 지우지 않고 soft-delete 한다`() {
            // given
            brawlerGearJpaRepository.save(BrawlerGearEntity(brawlerBrawlStarsId = 16000000L, gearBrawlStarsId = 62000000L))
            brawlerGearJpaRepository.save(BrawlerGearEntity(brawlerBrawlStarsId = 16000000L, gearBrawlStarsId = 62000001L))

            // when
            sut.updateBrawlerGears(brawlerBrawlStarsId = 16000000L, gearBrawlStarsIds = setOf(62000000L, 62000002L))

            // then
            val gears = brawlerGearJpaRepository.findAllByBrawlerBrawlStarsId(16000000L).associateBy { it.gearBrawlStarsId }
            assertThat(gears.keys).containsExactlyInAnyOrder(62000000L, 62000001L, 62000002L)
            assertThat(gears.getValue(62000000L).isDeleted).isFalse()
            assertThat(gears.getValue(62000001L).isDeleted).isTrue()
            assertThat(gears.getValue(62000002L).isDeleted).isFalse()
        }

        @Test
        fun `soft-delete 된 기어를 다시 연결하면 기존 행을 복구한다`() {
            // given
            brawlerGearJpaRepository.save(BrawlerGearEntity(brawlerBrawlStarsId = 16000000L, gearBrawlStarsId = 62000000L))
            sut.updateBrawlerGears(brawlerBrawlStarsId = 16000000L, gearBrawlStarsIds = emptySet())

            // when
            sut.updateBrawlerGears(brawlerBrawlStarsId = 16000000L, gearBrawlStarsIds = setOf(62000000L))

            // then
            val gears = brawlerGearJpaRepository.findAllByBrawlerBrawlStarsId(16000000L)
            assertThat(gears).hasSize(1)
            assertThat(gears[0].isDeleted).isFalse()
        }

        @Test
        fun `이미지를 올리는 동안에는 트랜잭션이 열려 있지 않고 올린 뒤 행을 만든다`() {
            // given
            val transactionActiveDuringUpload = mutableListOf<Boolean>()
            every { imageStorage.upload(key = any(), inputStream = any(), contentType = any()) } answers {
                transactionActiveDuringUpload += TransactionSynchronizationManager.isActualTransactionActive()
            }
            sut.registerBuffy(brawlerBrawlStarsId = 16000000L, type = BuffyType.GADGET)

            // when
            sut.uploadBrawlerImage(16000000L, image())
            sut.uploadBuffyImage(brawlerBrawlStarsId = 16000000L, buffyType = BuffyType.GADGET, upload = image())
            sut.uploadStarPowerImage(23000100L, image())
            sut.uploadGadgetImage(23000200L, image())
            sut.uploadHyperChargeImage(23000300L, image())

            // then
            assertThat(transactionActiveDuringUpload).containsExactly(false, false, false, false, false)
            assertThat(imageJpaRepository.findAll().map { it.type to it.storedName })
                .containsExactlyInAnyOrder(
                    BrawlStarsImageType.BRAWLER_PORTRAIT to "brawler/portrait/16000000.png",
                    BrawlStarsImageType.BUFFY_GADGET to "brawler/buffy_gadget/16000000.png",
                    BrawlStarsImageType.STAR_POWER to "starpower/23000100.png",
                    BrawlStarsImageType.GADGET to "gadget/23000200.png",
                    BrawlStarsImageType.HYPER_CHARGE to "hypercharge/23000300.png",
                )
        }

        private fun image() =
            ImageUpload(
                inputStream = byteArrayOf(1, 2, 3).inputStream(),
                contentType = "image/png",
                ext = "png",
            )
    }
