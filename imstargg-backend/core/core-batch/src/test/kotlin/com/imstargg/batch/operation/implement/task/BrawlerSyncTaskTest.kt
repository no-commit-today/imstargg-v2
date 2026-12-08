package com.imstargg.batch.operation.implement.task

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.support.alert.AlertCommand
import com.imstargg.batch.support.alert.AlertManager
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerItemEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlStarsApiBrawlerItemType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerGearEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.StarPowerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlStarsApiBrawlerItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlStarsApiBrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerGearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.StarPowerJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.ninjasquad.springmockk.MockkBean
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import java.time.Clock
import java.time.Instant

class BrawlerSyncTaskTest
    @Autowired
    constructor(
        private val sut: BrawlerSyncTask,
        private val brawlerJpaRepository: BrawlerJpaRepository,
        private val starPowerJpaRepository: StarPowerJpaRepository,
        private val brawlerGearJpaRepository: BrawlerGearJpaRepository,
        private val apiBrawlerRepository: BrawlStarsApiBrawlerJpaRepository,
        private val apiBrawlerItemRepository: BrawlStarsApiBrawlerItemJpaRepository,
        private val cleanUp: CleanUp,
    ) : CoreBatchContextTest() {
        @MockkBean(relaxUnitFun = true)
        private lateinit var alertManager: AlertManager

        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        @Test
        fun `새로운 브롤러를 감지하면 신규 알림을 발송한다`() {
            // given
            saveApiBrawler(id = 16000000, name = "Shelly")
            saveApiItem(brawlerId = 16000000, type = BrawlStarsApiBrawlerItemType.STAR_POWER, id = 23000076, name = "Shell Shock")

            // when
            sut.sync()

            // then
            val alerts = mutableListOf<AlertCommand>()
            verify(exactly = 1) { alertManager.alert(capture(alerts)) }
            assertThat(alerts[0].title).contains("새로운 브롤러 발견")
            assertThat(alerts[0].content).contains("Shelly")
            assertThat(alerts[0].content).contains("Shell Shock")
        }

        @Test
        fun `삭제된 브롤러를 감지하면 삭제 알림을 발송한다`() {
            // given
            brawlerJpaRepository.save(
                BrawlerEntity(brawlStarsId = 16000000, rarity = BrawlerRarity.STARTING_BRAWLER, role = BrawlerRole.DAMAGE_DEALER),
            )
            saveApiBrawler(id = 16000001, name = "Colt")
            brawlerJpaRepository.save(
                BrawlerEntity(brawlStarsId = 16000001, rarity = BrawlerRarity.STARTING_BRAWLER, role = BrawlerRole.DAMAGE_DEALER),
            )

            // when
            sut.sync()

            // then
            val alerts = mutableListOf<AlertCommand>()
            verify(exactly = 1) { alertManager.alert(capture(alerts)) }
            assertThat(alerts[0].title).contains("브롤러 삭제 감지")
            assertThat(alerts[0].content).contains("brawlStarsId=16000000")
        }

        @Test
        fun `기존 브롤러의 항목 추가와 삭제를 감지하면 변경 알림을 발송한다`() {
            // given
            brawlerJpaRepository.save(
                BrawlerEntity(brawlStarsId = 16000000, rarity = BrawlerRarity.STARTING_BRAWLER, role = BrawlerRole.DAMAGE_DEALER),
            )
            starPowerJpaRepository.save(StarPowerEntity(brawlStarsId = 23000076, brawlerBrawlStarsId = 16000000))
            brawlerGearJpaRepository.save(BrawlerGearEntity(brawlerBrawlStarsId = 16000000, gearBrawlStarsId = 62000001))
            brawlerGearJpaRepository.save(BrawlerGearEntity(brawlerBrawlStarsId = 16000000, gearBrawlStarsId = 62000002))
            saveApiBrawler(id = 16000000, name = "Shelly")
            saveApiItem(brawlerId = 16000000, type = BrawlStarsApiBrawlerItemType.STAR_POWER, id = 23000076, name = "Shell Shock")
            saveApiItem(brawlerId = 16000000, type = BrawlStarsApiBrawlerItemType.STAR_POWER, id = 23000077, name = "Band-Aid")
            saveApiItem(brawlerId = 16000000, type = BrawlStarsApiBrawlerItemType.GEAR, id = 62000001, name = "Speed")

            // when
            sut.sync()

            // then
            val alerts = mutableListOf<AlertCommand>()
            verify(exactly = 1) { alertManager.alert(capture(alerts)) }
            assertThat(alerts[0].title).contains("브롤러 변경 감지")
            assertThat(alerts[0].content).contains("Shelly(16000000) 스타파워 추가 Band-Aid(brawlStarsId=23000077)")
            assertThat(alerts[0].content).contains("Shelly(16000000) 기어 제거 brawlStarsId=62000002")
        }

        @Test
        fun `변경이 없으면 알림을 발송하지 않는다`() {
            // given
            brawlerJpaRepository.save(
                BrawlerEntity(brawlStarsId = 16000000, rarity = BrawlerRarity.STARTING_BRAWLER, role = BrawlerRole.DAMAGE_DEALER),
            )
            starPowerJpaRepository.save(StarPowerEntity(brawlStarsId = 23000076, brawlerBrawlStarsId = 16000000))
            saveApiBrawler(id = 16000000, name = "Shelly")
            saveApiItem(brawlerId = 16000000, type = BrawlStarsApiBrawlerItemType.STAR_POWER, id = 23000076, name = "Shell Shock")

            // when
            sut.sync()

            // then
            verify(exactly = 0) { alertManager.alert(any()) }
        }

        @Test
        fun `soft-delete 된 기어가 저장된 목록에 남아 있으면 알림을 발송하지 않는다`() {
            // given
            brawlerJpaRepository.save(
                BrawlerEntity(brawlStarsId = 16000000, rarity = BrawlerRarity.STARTING_BRAWLER, role = BrawlerRole.DAMAGE_DEALER),
            )
            brawlerGearJpaRepository.save(
                BrawlerGearEntity(brawlerBrawlStarsId = 16000000, gearBrawlStarsId = 62000005).apply { delete(Clock.systemUTC()) },
            )
            saveApiBrawler(id = 16000000, name = "Shelly")
            saveApiItem(brawlerId = 16000000, type = BrawlStarsApiBrawlerItemType.GEAR, id = 62000005, name = "RELOAD SPEED")

            // when
            sut.sync()

            // then
            verify(exactly = 0) { alertManager.alert(any()) }
        }

        @Test
        fun `저장된 브롤러 목록이 비어 있으면 등록된 브롤러가 있어도 감지 알림 없이 건너뜀 경고 하나만 발송한다`() {
            // given
            brawlerJpaRepository.save(
                BrawlerEntity(brawlStarsId = 16000000, rarity = BrawlerRarity.STARTING_BRAWLER, role = BrawlerRole.DAMAGE_DEALER),
            )

            // when
            sut.sync()

            // then
            val alerts = mutableListOf<AlertCommand>()
            verify(exactly = 1) { alertManager.alert(capture(alerts)) }
            assertThat(alerts[0].title).contains("저장된 브롤러 목록이 없어 감지를 건너뜀")
            assertThat(alerts[0].content).contains("brawlstars-api-list-sync")
        }

        private fun saveApiBrawler(
            id: Long,
            name: String,
        ) {
            apiBrawlerRepository.save(BrawlStarsApiBrawlerEntity(brawlStarsId = id, name = name, collectedAt = COLLECTED_AT))
        }

        private fun saveApiItem(
            brawlerId: Long,
            type: BrawlStarsApiBrawlerItemType,
            id: Long,
            name: String,
        ) {
            apiBrawlerItemRepository.save(
                BrawlStarsApiBrawlerItemEntity(
                    brawlerBrawlStarsId = brawlerId,
                    type = type,
                    brawlStarsId = id,
                    name = name,
                    collectedAt = COLLECTED_AT,
                ),
            )
        }

        companion object {
            private val COLLECTED_AT = Instant.parse("2026-12-09T22:30:00Z")
        }
    }
