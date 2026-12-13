package com.imstargg.worker.brawlstars.domain.collection

import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleAccumulationTally.Outcome
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class CollectionBattleAccumulationTallyTest {
    private val sut = CollectionBattleAccumulationTally()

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
    fun `읽으면 0 으로 돌아간다`() {
        // given
        sut.recordTick(idCount = 12, candidateCount = 10, targetCount = 9, readCount = 2, shortage = true)
        sut.recordMaintenanceTick()
        sut.recordRequest(Outcome.SUCCEEDED, insertedBattleCount = 3)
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
}
