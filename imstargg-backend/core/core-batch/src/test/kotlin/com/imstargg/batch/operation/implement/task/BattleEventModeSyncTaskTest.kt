package com.imstargg.batch.operation.implement.task

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.support.alert.AlertCommand
import com.imstargg.batch.support.alert.AlertManager
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.BrawlStarsApiEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventModeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BrawlStarsApiEventModeJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.ninjasquad.springmockk.MockkBean
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Instant

class BattleEventModeSyncTaskTest(
    private val sut: BattleEventModeSyncTask,
    private val battleEventModeJpaRepository: BattleEventModeJpaRepository,
    private val apiEventModeRepository: BrawlStarsApiEventModeJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @MockkBean(relaxUnitFun = true)
    private lateinit var alertManager: AlertManager

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `등록되지 않은 모드가 저장된 목록에 있으면 신규 알림을 발송한다`() {
        // given
        battleEventModeJpaRepository.save(BattleEventModeEntity(brawlStarsId = 1, brawlStarsName = "GEM GRAB"))
        saveApiMode(id = 1, name = "GEM GRAB")
        saveApiMode(id = 2, name = "HOCKEY")
        saveApiMode(id = 3, name = null)

        // when
        sut.sync()

        // then
        val alerts = mutableListOf<AlertCommand>()
        verify(exactly = 1) { alertManager.alert(capture(alerts)) }
        assertThat(alerts[0].title).contains("새로운 이벤트 모드 발견")
        assertThat(alerts[0].content).contains("id=2, name=HOCKEY")
        assertThat(alerts[0].content).contains("id=3, name=null")
        assertThat(alerts[0].content).doesNotContain("id=1,")
    }

    @Test
    fun `모두 등록돼 있으면 알림을 발송하지 않는다`() {
        // given
        battleEventModeJpaRepository.save(BattleEventModeEntity(brawlStarsId = 1, brawlStarsName = "GEM GRAB"))
        saveApiMode(id = 1, name = "GEM GRAB")

        // when
        sut.sync()

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `저장된 모드 목록이 비어 있으면 감지 알림 없이 건너뜀 경고 하나만 발송한다`() {
        // given
        battleEventModeJpaRepository.save(BattleEventModeEntity(brawlStarsId = 1, brawlStarsName = "GEM GRAB"))

        // when
        sut.sync()

        // then
        val alerts = mutableListOf<AlertCommand>()
        verify(exactly = 1) { alertManager.alert(capture(alerts)) }
        assertThat(alerts[0].title).contains("저장된 이벤트 모드 목록이 없어 감지를 건너뜀")
        assertThat(alerts[0].content).contains("brawlstars-api-list-sync")
    }

    private fun saveApiMode(
        id: Long,
        name: String?,
    ) {
        apiEventModeRepository.save(
            BrawlStarsApiEventModeEntity(brawlStarsId = id, name = name, collectedAt = Instant.parse("2026-12-09T22:30:00Z")),
        )
    }
}
