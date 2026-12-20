package com.imstargg.worker.brawlstars.domain.collection

import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleAccumulationTally.Outcome
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.util.concurrent.atomic.AtomicReference

class CollectionFullBattleAccumulationTallyTest {
    private val now = AtomicReference(Instant.parse("2026-12-14T03:00:00Z"))
    private val sut = CollectionFullBattleAccumulationTally(clockReading(now))

    @Test
    fun `틱마다 고른 ID 와 줄이 있던 것과 맞은 것을 더한다`() {
        // given
        sut.recordTick(idCount = 3, candidateCount = 3, targetCount = 2, readCount = 1, shortage = false)
        sut.recordTick(idCount = 6, candidateCount = 5, targetCount = 1, readCount = 2, shortage = false)
        sut.recordTick(idCount = 9, candidateCount = 7, targetCount = 0, readCount = 3, shortage = true)

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.ticks).isEqualTo(3)
        assertThat(snapshot.firstReadShortageTicks).isEqualTo(2)
        assertThat(snapshot.shortageTicks).isEqualTo(1)
        assertThat(snapshot.candidateIds).isEqualTo(18)
        assertThat(snapshot.candidatePlayers).isEqualTo(15)
        assertThat(snapshot.targetPlayers).isEqualTo(3)
    }

    @Test
    fun `넘긴 틱과 점검 틱과 실패한 틱은 돈 틱과 따로 센다`() {
        // given
        sut.recordSkippedTick()
        sut.recordSkippedTick()
        sut.recordMaintenanceTick()
        sut.recordFailedTick()

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.skippedTicks).isEqualTo(2)
        assertThat(snapshot.maintenanceTicks).isEqualTo(1)
        assertThat(snapshot.failedTicks).isEqualTo(1)
        assertThat(snapshot.ticks).isZero()
        assertThat(snapshot.isEmpty).isFalse()
    }

    @Test
    fun `요청을 결과별로 세고 받은 전투와 만들 수 없던 전투와 넣은 전투와 재시도를 더한다`() {
        // given
        sut.recordRequest(
            outcome = Outcome.SUCCEEDED,
            receivedBattleCount = 25,
            unbuildableBattleCount = 1,
            insertedBattleCount = 20,
            retryCount = 1,
        )
        sut.recordRequest(outcome = Outcome.SUCCEEDED, receivedBattleCount = 10, insertedBattleCount = 3)
        sut.recordRequest(outcome = Outcome.WRITE_FAILED, receivedBattleCount = 5, unbuildableBattleCount = 2, retryCount = 2)
        sut.recordRequest(Outcome.NOT_FOUND)
        sut.recordRequest(Outcome.TOO_MANY_REQUESTS)
        sut.recordRequest(Outcome.UNDER_MAINTENANCE)
        sut.recordRequest(Outcome.FAILED)
        sut.recordRequest(Outcome.FAILED)

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.requests).isEqualTo(8)
        assertThat(snapshot.notFound).isEqualTo(1)
        assertThat(snapshot.tooManyRequests).isEqualTo(1)
        assertThat(snapshot.underMaintenance).isEqualTo(1)
        assertThat(snapshot.failed).isEqualTo(2)
        assertThat(snapshot.writeFailed).isEqualTo(1)
        assertThat(snapshot.receivedBattles).isEqualTo(40)
        assertThat(snapshot.unbuildableBattles).isEqualTo(3)
        assertThat(snapshot.insertedBattles).isEqualTo(23)
        assertThat(snapshot.retries).isEqualTo(3)
    }

    @Test
    fun `읽으면 0 으로 돌아간다`() {
        // given
        sut.recordTick(idCount = 3, candidateCount = 3, targetCount = 2, readCount = 2, shortage = true)
        sut.recordSkippedTick()
        sut.recordMaintenanceTick()
        sut.recordFailedTick()
        sut.recordRequest(
            outcome = Outcome.SUCCEEDED,
            receivedBattleCount = 25,
            unbuildableBattleCount = 1,
            insertedBattleCount = 20,
            retryCount = 1,
        )
        sut.recordRequest(outcome = Outcome.WRITE_FAILED, receivedBattleCount = 5, retryCount = 2)
        sut.recordRequest(Outcome.NOT_FOUND)
        sut.recordRequest(Outcome.TOO_MANY_REQUESTS)
        sut.recordRequest(Outcome.UNDER_MAINTENANCE)
        sut.recordRequest(Outcome.FAILED)
        val first = sut.drain()

        // when
        val second = sut.drain()

        // then
        assertThat(first.isEmpty).isFalse()
        assertThat(second.isEmpty).isTrue()
        assertThat(second).isEqualTo(
            CollectionFullBattleAccumulationTallySnapshot(
                ticks = 0,
                skippedTicks = 0,
                maintenanceTicks = 0,
                firstReadShortageTicks = 0,
                shortageTicks = 0,
                failedTicks = 0,
                requests = 0,
                notFound = 0,
                tooManyRequests = 0,
                underMaintenance = 0,
                failed = 0,
                writeFailed = 0,
                receivedBattles = 0,
                unbuildableBattles = 0,
                insertedBattles = 0,
                retries = 0,
                candidateIds = 0,
                candidatePlayers = 0,
                targetPlayers = 0,
                elapsedMs = 0,
            ),
        )
    }

    @Test
    fun `실패한 틱만 있어도 비어 있지 않다`() {
        // given
        sut.recordFailedTick()

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.isEmpty).isFalse()
    }

    @Test
    fun `기록이 없으면 비어 있다`() {
        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.isEmpty).isTrue()
    }

    @Test
    fun `경과 시간은 셈을 만든 때부터 잰다`() {
        // given
        sut.recordMaintenanceTick()
        now.set(now.get().plus(Duration.ofMillis(300_250)))

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.elapsedMs).isEqualTo(300_250)
    }

    @Test
    fun `모은 것을 되돌리면 다음 경과 시간은 그때부터 잰다`() {
        // given
        sut.recordMaintenanceTick()
        now.set(now.get().plusSeconds(300))
        sut.drain()
        sut.recordMaintenanceTick()
        now.set(now.get().plusSeconds(301))

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.elapsedMs).isEqualTo(301_000)
    }

    @Test
    fun `모은 것이 없으면 창을 되돌리지 않아 다음 경과 시간이 그 구간을 품는다`() {
        // given - 모은 것 없이 5분이 지나 읽고, 그 뒤 5분에 하나를 모은다
        now.set(now.get().plusSeconds(300))
        val empty = sut.drain()
        sut.recordMaintenanceTick()
        now.set(now.get().plusSeconds(300))

        // when
        val snapshot = sut.drain()

        // then
        assertThat(empty.isEmpty).isTrue()
        assertThat(empty.elapsedMs).isEqualTo(300_000)
        assertThat(snapshot.elapsedMs).isEqualTo(600_000)
    }

    /** [now] 에 정해 둔 시각을 읽는다. 값을 바꿔 시간이 흐른 것을 흉내 낸다. */
    private fun clockReading(now: AtomicReference<Instant>): Clock =
        object : Clock() {
            override fun getZone(): ZoneId = ZoneOffset.UTC

            override fun withZone(zone: ZoneId): Clock = this

            override fun instant(): Instant = now.get()
        }
}
