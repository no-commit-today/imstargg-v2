package com.imstargg.core.batch.job.operation.task

import com.imstargg.CoreBatchContextTest
import com.imstargg.core.batch.support.alert.AlertCommand
import com.imstargg.core.batch.support.alert.AlertManager
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventEntityFixture.Companion.aBattleEventEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventRotationEntityFixture.Companion.aBattleEventRotationEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleEventRotationItemEntityFixture.Companion.aBattleEventRotationItemEntity
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.OffsetDateTime

class BattleEventRotationAlertTaskTest(
    private val battleEventJpaRepository: BattleEventJpaRepository,
    private val battleEventRotationJpaRepository: BattleEventRotationJpaRepository,
    private val battleEventRotationItemJpaRepository: BattleEventRotationItemJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val alertManager = mockk<AlertManager>(relaxUnitFun = true)

    private val sut =
        BattleEventRotationAlertTask(
            alertManager = alertManager,
            battleEventJpaRepository = battleEventJpaRepository,
            battleEventRotationJpaRepository = battleEventRotationJpaRepository,
            battleEventRotationItemJpaRepository = battleEventRotationItemJpaRepository,
        )

    /** "없음" 수집분은 등록된 [OTHER_EVENT_ID] 하나만 담는다. */
    @BeforeEach
    fun setUp() {
        battleEventJpaRepository.save(aBattleEventEntity().withBrawlStarsId(OTHER_EVENT_ID).build())
    }

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `구간의 수집분에 처음 나온 미등록 이벤트를 알린다`() {
        // given
        saveRotation("09:00", OTHER_EVENT_ID)
        saveRotation("10:00", EVENT_A)

        // when
        sut.alert(WINDOW)

        // then
        val alert = slot<AlertCommand>()
        verify(exactly = 1) { alertManager.alert(capture(alert)) }
        assertThat(alert.captured.title).endsWith("[battleEventRotationAlertJob] 미등록 배틀 이벤트 첫 등장")
        assertThat(alert.captured.content).isEqualTo(
            """
            eventBrawlStarsId=$EVENT_A,
            modeBrawlStarsId=$MODE_ID,
            map=$MAP_NAME
            """.trimIndent(),
        )
    }

    @Test
    fun `앞 수집분에도 있던 이벤트는 알리지 않는다`() {
        // given
        saveRotation("09:00", EVENT_A)
        saveRotation("10:00", EVENT_A)

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `등록된 이벤트는 알리지 않는다`() {
        // given
        battleEventJpaRepository.save(aBattleEventEntity().withBrawlStarsId(EVENT_A).build())
        saveRotation("09:00", OTHER_EVENT_ID)
        saveRotation("10:00", EVENT_A)

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `한 수집분의 두 슬롯에 같은 이벤트가 있어도 한 번만 알린다`() {
        // given
        saveRotation("09:00", OTHER_EVENT_ID)
        saveRotation("10:00", EVENT_A, EVENT_A)

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 1) { alertManager.alert(any()) }
    }

    @Test
    fun `구간의 수집분이 둘이면 각자 앞 수집분과 견준다`() {
        // given
        saveRotation("09:00", OTHER_EVENT_ID)
        saveRotation("09:30", EVENT_A)
        saveRotation("10:00", EVENT_A, EVENT_B)

        // when
        sut.alert(WINDOW)

        // then
        val alerts = mutableListOf<AlertCommand>()
        verify(exactly = 2) { alertManager.alert(capture(alerts)) }
        assertThat(alerts.map { it.content })
            .anySatisfy { assertThat(it).contains("eventBrawlStarsId=$EVENT_A,") }
            .anySatisfy { assertThat(it).contains("eventBrawlStarsId=$EVENT_B,") }
    }

    @Test
    fun `한 실행에서 같은 이벤트는 한 번만 알린다`() {
        // given
        saveRotation("09:00", OTHER_EVENT_ID)
        saveRotation("09:20", EVENT_A)
        saveRotation("09:40", OTHER_EVENT_ID)
        saveRotation("10:00", EVENT_A)

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 1) { alertManager.alert(any()) }
    }

    @Test
    fun `로테이션에서 빠졌다가 다시 나온 미등록 이벤트는 다시 알린다`() {
        // given
        saveRotation("08:00", EVENT_A)
        saveRotation("09:00", OTHER_EVENT_ID)
        saveRotation("10:00", EVENT_A)

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 1) { alertManager.alert(any()) }
    }

    @Test
    fun `구간에 수집분이 없으면 알리지 않는다`() {
        // given
        saveRotation("09:00", EVENT_A)

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `앞 수집분이 없으면 알리지 않는다`() {
        // given
        saveRotation("10:00", EVENT_A)

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `구간 시작 시각의 수집분은 처리한다`() {
        // given
        saveRotation("09:00", OTHER_EVENT_ID)
        saveRotation("09:10", EVENT_A)

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 1) { alertManager.alert(any()) }
    }

    @Test
    fun `구간 끝 시각의 수집분은 처리하지 않는다`() {
        // given
        saveRotation("09:00", OTHER_EVENT_ID)
        saveRotation("10:10", EVENT_A)

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    private fun saveRotation(
        kstTime: String,
        vararg eventBrawlStarsIds: Long,
    ) {
        val rotation =
            battleEventRotationJpaRepository.save(
                aBattleEventRotationEntity().withCollectedAt(kst(kstTime)).build(),
            )
        eventBrawlStarsIds.forEachIndexed { index, eventBrawlStarsId ->
            battleEventRotationItemJpaRepository.save(
                aBattleEventRotationItemEntity()
                    .withBattleEventRotation(rotation)
                    .withEventBrawlStarsId(eventBrawlStarsId)
                    .withSlotId(index + 1)
                    .withEventModeBrawlStarsId(MODE_ID)
                    .withEventMapName(MAP_NAME)
                    .build(),
            )
        }
    }

    private fun kst(time: String): Instant = OffsetDateTime.parse("2026-11-28T$time:00+09:00").toInstant()

    companion object {
        /** 2026-11-28 KST 09:10 ~ 10:10 구간 */
        private const val WINDOW = 498_841L
        private const val EVENT_A = 15_009_001L
        private const val EVENT_B = 15_009_002L
        private const val OTHER_EVENT_ID = 15_009_999L
        private const val MODE_ID = 17L
        private const val MAP_NAME = "Hyacinth House"
    }
}
