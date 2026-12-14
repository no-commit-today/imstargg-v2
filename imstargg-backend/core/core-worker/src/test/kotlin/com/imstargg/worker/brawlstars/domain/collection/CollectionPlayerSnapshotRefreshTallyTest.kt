package com.imstargg.worker.brawlstars.domain.collection

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Duration
import java.time.Instant

class CollectionPlayerSnapshotRefreshTallyTest {
    private val now = Instant.parse("2026-12-10T00:00:00Z")
    private val sut = CollectionPlayerSnapshotRefreshTally()

    @Test
    fun `결과별로 센다`() {
        // given
        sut.record(CollectionPlayerSnapshotRefreshResult.Fetched(inserted()), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.Fetched(inserted()), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.NotFound(inserted()), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.UnderMaintenance, now)
        sut.record(CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = false), now)
        sut.recordSkippedTick()
        sut.recordMaintenanceTick()
        sut.recordMaintenanceTick()

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.fetched).isEqualTo(2)
        assertThat(snapshot.notFound).isEqualTo(1)
        assertThat(snapshot.underMaintenance).isEqualTo(1)
        assertThat(snapshot.failed).isEqualTo(1)
        assertThat(snapshot.writeFailed).isEqualTo(0)
        assertThat(snapshot.skippedTicks).isEqualTo(1)
        assertThat(snapshot.maintenanceTicks).isEqualTo(2)
    }

    @Test
    fun `넣은 것과 고쳐 쓴 것을 가른다`() {
        // given
        sut.record(CollectionPlayerSnapshotRefreshResult.Fetched(inserted()), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.Fetched(updated(now.minus(Duration.ofDays(30)))), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.NotFound(updated(now.minus(Duration.ofDays(30)))), now)

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.inserted).isEqualTo(1)
        assertThat(snapshot.updated).isEqualTo(2)
    }

    @Test
    fun `앞선 받은 시각이 7일 안이면 따로 센다`() {
        // given
        sut.record(CollectionPlayerSnapshotRefreshResult.Fetched(updated(now.minus(Duration.ofDays(6)))), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.NotFound(updated(now.minus(Duration.ofDays(6)))), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.Fetched(updated(now.minus(Duration.ofDays(8)))), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.Fetched(inserted()), now)

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.rewrittenWithin7Days).isEqualTo(2)
    }

    @Test
    fun `쓰기 실패는 실패와 따로 센다`() {
        // given
        sut.record(CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = true), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = true), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = false), now)

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.writeFailed).isEqualTo(2)
        assertThat(snapshot.failed).isEqualTo(1)
    }

    @Test
    fun `고른 ID 와 후보와 아직 받지 않은 후보를 센다`() {
        // given
        sut.recordCandidates(idCount = 51, candidateCount = 44, unfetchedCount = 21)
        sut.recordCandidates(idCount = 52, candidateCount = 43, unfetchedCount = 20)

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.candidateIds).isEqualTo(103)
        assertThat(snapshot.candidates).isEqualTo(87)
        assertThat(snapshot.unfetchedCandidates).isEqualTo(41)
    }

    @Test
    fun `후보 없이 고른 ID 만 있어도 비지 않았다`() {
        // given
        sut.recordCandidates(idCount = 51, candidateCount = 0, unfetchedCount = 0)

        // when
        val snapshot = sut.drain()

        // then
        assertThat(snapshot.isEmpty).isFalse()
        assertThat(snapshot.candidateIds).isEqualTo(51)
    }

    @Test
    fun `읽으면 0 으로 돌아간다`() {
        // given
        sut.record(CollectionPlayerSnapshotRefreshResult.Fetched(updated(now.minus(Duration.ofDays(1)))), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.NotFound(inserted()), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.UnderMaintenance, now)
        sut.record(CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = true), now)
        sut.record(CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = false), now)
        sut.recordCandidates(idCount = 51, candidateCount = 44, unfetchedCount = 10)
        sut.recordSkippedTick()
        sut.recordMaintenanceTick()
        val first = sut.drain()

        // when
        val second = sut.drain()

        // then
        assertThat(first.isEmpty).isFalse()
        assertThat(second.isEmpty).isTrue()
        assertThat(second).isEqualTo(
            CollectionPlayerSnapshotRefreshTallySnapshot(
                fetched = 0,
                notFound = 0,
                underMaintenance = 0,
                failed = 0,
                writeFailed = 0,
                inserted = 0,
                updated = 0,
                rewrittenWithin7Days = 0,
                candidateIds = 0,
                candidates = 0,
                unfetchedCandidates = 0,
                skippedTicks = 0,
                maintenanceTicks = 0,
            ),
        )
    }

    private fun inserted() = CollectionPlayerSnapshotWrite(inserted = true, previousReceivedAt = null)

    private fun updated(previousReceivedAt: Instant) =
        CollectionPlayerSnapshotWrite(inserted = false, previousReceivedAt = previousReceivedAt)
}
