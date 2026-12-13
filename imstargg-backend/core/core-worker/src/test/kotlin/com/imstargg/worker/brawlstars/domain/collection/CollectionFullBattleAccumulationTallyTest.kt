package com.imstargg.worker.brawlstars.domain.collection

import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleAccumulationTally.Outcome
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class CollectionFullBattleAccumulationTallyTest {
    private val sut = CollectionFullBattleAccumulationTally()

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
        sut.recordRequest(Outcome.SUCCEEDED, receivedBattleCount = 25, unbuildableBattleCount = 1, insertedBattleCount = 20, retryCount = 1)
        sut.recordRequest(Outcome.SUCCEEDED, receivedBattleCount = 10, insertedBattleCount = 3)
        sut.recordRequest(Outcome.WRITE_FAILED, receivedBattleCount = 5, unbuildableBattleCount = 2, retryCount = 2)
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
        sut.recordRequest(Outcome.SUCCEEDED, receivedBattleCount = 25, unbuildableBattleCount = 1, insertedBattleCount = 20, retryCount = 1)
        sut.recordRequest(Outcome.WRITE_FAILED, receivedBattleCount = 5, retryCount = 2)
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
}
