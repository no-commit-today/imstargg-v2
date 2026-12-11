package com.imstargg.worker.brawlstars.domain.collection

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Instant

class CollectionPlayerSnapshotCandidatesTest {
    private val base = Instant.parse("2026-12-11T00:00:00Z")

    @Test
    fun `스냅샷이 없는 후보를 먼저 고른다`() {
        // given
        val candidates =
            listOf(
                candidate(1, base),
                candidate(2, null),
                candidate(3, base.minusSeconds(100)),
                candidate(4, null),
            )

        // when
        val actual = CollectionPlayerSnapshotCandidates.pick(candidates, 2)

        // then
        assertThat(actual.map { it.collectionPlayerId }).containsExactly(2L, 4L)
    }

    @Test
    fun `그다음은 받은 시각이 이른 것부터다`() {
        // given
        val candidates =
            listOf(
                candidate(1, base.plusSeconds(30)),
                candidate(2, null),
                candidate(3, base),
                candidate(4, base.plusSeconds(10)),
            )

        // when
        val actual = CollectionPlayerSnapshotCandidates.pick(candidates, 3)

        // then
        assertThat(actual.map { it.collectionPlayerId }).containsExactly(2L, 3L, 4L)
    }

    @Test
    fun `같으면 ID 가 작은 것부터다`() {
        // given
        val candidates =
            listOf(
                candidate(9, base),
                candidate(7, null),
                candidate(3, base),
                candidate(5, null),
            )

        // when
        val actual = CollectionPlayerSnapshotCandidates.pick(candidates, 4)

        // then
        assertThat(actual.map { it.collectionPlayerId }).containsExactly(5L, 7L, 3L, 9L)
    }

    @Test
    fun `후보가 모자라면 있는 만큼만 준다`() {
        // given
        val candidates = listOf(candidate(1, null), candidate(2, base))

        // when
        val actual = CollectionPlayerSnapshotCandidates.pick(candidates, 10)

        // then
        assertThat(actual.map { it.collectionPlayerId }).containsExactly(1L, 2L)
    }

    @Test
    fun `후보가 없으면 빈 목록이다`() {
        // when
        val actual = CollectionPlayerSnapshotCandidates.pick(emptyList(), 5)

        // then
        assertThat(actual).isEmpty()
    }

    private fun candidate(
        id: Long,
        receivedAt: Instant?,
    ) = CollectionPlayerSnapshotCandidate(
        collectionPlayerId = id,
        brawlStarsTag = "#P$id",
        receivedAt = receivedAt,
    )
}
