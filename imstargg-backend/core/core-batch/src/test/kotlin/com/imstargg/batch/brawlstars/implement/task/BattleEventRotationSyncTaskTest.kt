package com.imstargg.batch.brawlstars.implement.task

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.ScheduledEventLocationResponse
import com.imstargg.client.brawlstars.response.ScheduledEventResponse
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventRotationJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.support.datetime.KOREA_ZONE
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Instant
import java.time.OffsetDateTime

class BattleEventRotationSyncTaskTest(
    private val brawlStarsClient: BrawlStarsClient,
    private val battleEventRotationJpaRepository: BattleEventRotationJpaRepository,
    private val battleEventRotationItemJpaRepository: BattleEventRotationItemJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `끝난 이벤트가 없으면 한 번만 받아 저장한다`() {
        // given
        every { brawlStarsClient.getEventRotation() } returns
            listOf(
                scheduledEvent(eventId = NEW_EVENT_ID, endTime = "2026-12-28T11:00:00+09:00"),
                scheduledEvent(eventId = LONG_EVENT_ID, endTime = "2026-12-29T17:00:00+09:00"),
            )

        // when
        sut("2026-12-28T09:01:00+09:00").sync()

        // then
        verify(exactly = 1) { brawlStarsClient.getEventRotation() }
        assertThat(savedRotations())
            .containsExactly(at("2026-12-28T09:01:00+09:00") to listOf(NEW_EVENT_ID, LONG_EVENT_ID))
    }

    @Test
    fun `끝난 이벤트가 섞여 있으면 없어질 때까지 다시 받아 그때의 목록만 받은 시각으로 저장한다`() {
        // given
        val staleRotation =
            listOf(
                scheduledEvent(eventId = ENDED_EVENT_ID, endTime = "2026-12-28T09:00:00+09:00"),
                scheduledEvent(eventId = LONG_EVENT_ID, endTime = "2026-12-29T17:00:00+09:00"),
            )
        val newRotation =
            listOf(
                scheduledEvent(eventId = NEW_EVENT_ID, endTime = "2026-12-28T11:00:00+09:00"),
                scheduledEvent(eventId = LONG_EVENT_ID, endTime = "2026-12-29T17:00:00+09:00"),
            )
        every { brawlStarsClient.getEventRotation() } returnsMany listOf(staleRotation, staleRotation, newRotation)

        // when
        sut("2026-12-28T09:00:00+09:00", "2026-12-28T09:00:30+09:00", "2026-12-28T09:01:00+09:00").sync()

        // then
        verify(exactly = 3) { brawlStarsClient.getEventRotation() }
        assertThat(savedRotations())
            .containsExactly(at("2026-12-28T09:01:00+09:00") to listOf(NEW_EVENT_ID, LONG_EVENT_ID))
    }

    @Test
    fun `정한 횟수까지 끝난 이벤트가 남아 있으면 마지막으로 받은 목록을 저장한다`() {
        // given
        every { brawlStarsClient.getEventRotation() } returns
            listOf(scheduledEvent(eventId = ENDED_EVENT_ID, endTime = "2026-12-28T09:00:00+09:00"))

        // when
        sut("2026-12-28T09:01:00+09:00").sync()

        // then
        verify(exactly = 31) { brawlStarsClient.getEventRotation() }
        assertThat(savedRotations())
            .containsExactly(at("2026-12-28T09:01:00+09:00") to listOf(ENDED_EVENT_ID))
    }

    /** [requestedAts] 는 목록을 받을 때마다 차례로 읽히는 시각이다. 다 읽히면 마지막 시각이 이어진다. */
    private fun sut(vararg requestedAts: String): BattleEventRotationSyncTask =
        BattleEventRotationSyncTask(
            clock =
                mockk<Clock> {
                    every { instant() } returnsMany requestedAts.map(::at)
                    every { zone } returns KOREA_ZONE
                },
            brawlStarsClient = brawlStarsClient,
            battleEventRotationJpaRepository = battleEventRotationJpaRepository,
            battleEventRotationItemJpaRepository = battleEventRotationItemJpaRepository,
            transactionRunner = transactionRunner,
            requestIntervalMillis = 0,
        )

    private fun savedRotations(): List<Pair<Instant, List<Long>>> =
        battleEventRotationJpaRepository.findAll().map { rotation ->
            rotation.collectedAt to
                battleEventRotationItemJpaRepository.findAllByBattleEventRotation(rotation).map { it.eventBrawlStarsId }
        }

    private fun scheduledEvent(
        eventId: Long,
        endTime: String,
    ) = ScheduledEventResponse(
        startTime = OffsetDateTime.parse(endTime).minusHours(24),
        endTime = OffsetDateTime.parse(endTime),
        slotId = 1,
        event =
            ScheduledEventLocationResponse(
                id = eventId,
                mode = "gemGrab",
                modeId = 0,
                map = "Hard Rock Mine",
                modifiers = null,
            ),
    )

    private fun at(value: String): Instant = OffsetDateTime.parse(value).toInstant()

    companion object {
        private const val ENDED_EVENT_ID = 15_000_001L
        private const val NEW_EVENT_ID = 15_000_002L
        private const val LONG_EVENT_ID = 15_000_003L
    }
}
