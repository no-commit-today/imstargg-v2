package com.imstargg.worker.brawlstars.domain.collection

import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleAccumulationTally.Outcome
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleFilterCounts.Filtered
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.util.concurrent.atomic.AtomicReference

class CollectionBattleAccumulationTallyTest {
    private val now = AtomicReference(Instant.parse("2026-12-14T03:00:00Z"))
    private val sut = CollectionBattleAccumulationTally(clockReading(now))

    @Test
    fun `틱마다 고른 ID 와 줄이 있던 것과 맞은 것을 더한다`() {
        // given
        sut.recordTick(idCount = 12, candidateCount = 10, targetCount = 9, readCount = 1, shortage = false)
        sut.recordTick(idCount = 30, candidateCount = 25, targetCount = 4, readCount = 2, shortage = false)
        sut.recordTick(idCount = 50, candidateCount = 40, targetCount = 2, readCount = 3, shortage = true)

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.ticks).isEqualTo(3)
        assertThat(snapshot.firstReadShortageTicks).isEqualTo(2)
        assertThat(snapshot.shortageTicks).isEqualTo(1)
        assertThat(snapshot.candidateIds).isEqualTo(92)
        assertThat(snapshot.candidatePlayers).isEqualTo(75)
        assertThat(snapshot.targetPlayers).isEqualTo(15)
    }

    @Test
    fun `점검 틱은 돈 틱과 따로 센다`() {
        // given
        sut.recordMaintenanceTick()
        sut.recordMaintenanceTick()

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.maintenanceTicks).isEqualTo(2)
        assertThat(snapshot.ticks).isZero()
    }

    @Test
    fun `요청을 결과별로 세고 넣은 전투 수를 더한다`() {
        // given
        sut.recordRequest(Outcome.SUCCEEDED, insertedBattleCount = 3)
        sut.recordRequest(Outcome.SUCCEEDED, insertedBattleCount = 4)
        sut.recordRequest(Outcome.SUCCEEDED)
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
        assertThat(snapshot.insertedBattles).isEqualTo(7)
    }

    @Test
    fun `성공한 요청마다 수집 필터의 수를 더한다`() {
        // given
        sut.recordRequest(
            outcome = Outcome.SUCCEEDED,
            insertedBattleCount = 1,
            filterCounts = filterCounts(targetRankBattles = 2, minTrophy = 3),
        )
        sut.recordRequest(
            outcome = Outcome.SUCCEEDED,
            insertedBattleCount = 0,
            filterCounts = filterCounts(targetRankBattles = 1, minTrophy = 4),
        )

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.filterCounts).isEqualTo(filterCounts(targetRankBattles = 3, minTrophy = 7))
    }

    @Test
    fun `수집 필터의 수만 있어도 비어 있지 않다`() {
        // given - 요청 수를 세지 않는 경로는 없지만, 비었는지는 필터의 수로도 판정한다
        val snapshot =
            CollectionBattleAccumulationTallySnapshot(
                ticks = 0,
                firstReadShortageTicks = 0,
                shortageTicks = 0,
                maintenanceTicks = 0,
                requests = 0,
                notFound = 0,
                tooManyRequests = 0,
                underMaintenance = 0,
                failed = 0,
                insertedBattles = 0,
                candidateIds = 0,
                candidatePlayers = 0,
                targetPlayers = 0,
                failedTicks = 0,
                elapsedMs = 0,
                filterCounts = filterCounts(targetRankBattles = 0, minTrophy = 1),
            )

        // then
        assertThat(snapshot.isEmpty).isFalse()
    }

    @Test
    fun `읽으면 0 으로 돌아간다`() {
        // given
        sut.recordTick(idCount = 12, candidateCount = 10, targetCount = 9, readCount = 2, shortage = true)
        sut.recordMaintenanceTick()
        sut.recordFailedTick()
        sut.recordRequest(
            outcome = Outcome.SUCCEEDED,
            insertedBattleCount = 3,
            filterCounts = filterCounts(targetRankBattles = 1, minTrophy = 2),
        )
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
            CollectionBattleAccumulationTallySnapshot(
                ticks = 0,
                firstReadShortageTicks = 0,
                shortageTicks = 0,
                maintenanceTicks = 0,
                requests = 0,
                notFound = 0,
                tooManyRequests = 0,
                underMaintenance = 0,
                failed = 0,
                insertedBattles = 0,
                candidateIds = 0,
                candidatePlayers = 0,
                targetPlayers = 0,
                failedTicks = 0,
                elapsedMs = 0,
            ),
        )
    }

    @Test
    fun `기록이 없으면 비어 있다`() {
        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.isEmpty).isTrue()
    }

    @Test
    fun `실패한 틱은 돈 틱과 따로 세고 그것만 있어도 비어 있지 않다`() {
        // given
        sut.recordFailedTick()
        sut.recordFailedTick()

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.failedTicks).isEqualTo(2)
        assertThat(snapshot.ticks).isZero()
        assertThat(snapshot.isEmpty).isFalse()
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

    private fun filterCounts(
        targetRankBattles: Long,
        minTrophy: Long,
    ) = CollectionBattleFilterCounts(
        targetRankBattles = targetRankBattles,
        filteredBattles = mapOf(Filtered(BattleEventModeResultType.RANK, CollectionBattleFilterReason.MIN_TROPHY) to minTrophy),
    )

    /** [now] 에 정해 둔 시각을 읽는다. 값을 바꿔 시간이 흐른 것을 흉내 낸다. */
    private fun clockReading(now: AtomicReference<Instant>): Clock =
        object : Clock() {
            override fun getZone(): ZoneId = ZoneOffset.UTC

            override fun withZone(zone: ZoneId): Clock = this

            override fun instant(): Instant = now.get()
        }
}
