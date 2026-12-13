package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerCandidateRate
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import io.mockk.verifySequence
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.within
import org.junit.jupiter.api.Test
import org.springframework.test.util.ReflectionTestUtils

class CollectionPlayerTargetReaderTest {
    private val candidateReader = mockk<CollectionPlayerCandidateReader>()
    private val sut = CollectionPlayerTargetReader(candidateReader)
    private val everyone: (CollectionPlayerEntity) -> Boolean = { true }

    @Test
    fun `조건에 맞지 않는 줄은 주지 않는다`() {
        // given
        every { candidateReader.read(any()) } returns candidates(idCount = 12, players(1L..4L))

        // when
        val actual = sut.read(neededCount = 2, rate = CollectionPlayerCandidateRate()) { it.id!! % 2 == 0L }

        // then
        assertThat(actual.players.map { it.id }).containsExactly(2L, 4L)
        assertThat(actual.readCount).isEqualTo(1)
    }

    @Test
    fun `모자라면 두 번까지 다시 읽어 채운다`() {
        // given
        every { candidateReader.read(any()) } returnsMany
            listOf(
                candidates(idCount = 12, players(1L..2L)),
                candidates(idCount = 36, players(3L..5L)),
            )

        // when
        val actual = sut.read(neededCount = 5, rate = CollectionPlayerCandidateRate(), isTarget = everyone)

        // then
        assertThat(actual.players.map { it.id }).containsExactly(1L, 2L, 3L, 4L, 5L)
        verify(exactly = 2) { candidateReader.read(any()) }
    }

    @Test
    fun `세 번 읽고도 모자라면 모자란 채 돌려준다`() {
        // given
        every { candidateReader.read(any()) } returnsMany
            listOf(
                candidates(idCount = 12, players(1L..1L)),
                candidates(idCount = 12, players(2L..2L)),
                candidates(idCount = 12, players(3L..3L)),
                candidates(idCount = 12, players(4L..5L)),
            )

        // when
        val actual = sut.read(neededCount = 5, rate = CollectionPlayerCandidateRate(), isTarget = everyone)

        // then
        assertThat(actual.players.map { it.id }).containsExactly(1L, 2L, 3L)
        assertThat(actual.readCount).isEqualTo(3)
        verify(exactly = 3) { candidateReader.read(any()) }
    }

    @Test
    fun `풀이 비었으면 세 번 읽고 빈 목록을 준다`() {
        // given
        every { candidateReader.read(any()) } returns candidates(idCount = 0, emptyList())
        val rate = CollectionPlayerCandidateRate()

        // when
        val actual = sut.read(neededCount = 5, rate = rate, isTarget = everyone)

        // then
        assertThat(actual.players).isEmpty()
        assertThat(actual.idCount).isZero()
        assertThat(actual.readCount).isEqualTo(3)
        assertThat(rate.value).isEqualTo(0.85)
        verify(exactly = 3) { candidateReader.read(any()) }
    }

    @Test
    fun `조건에 맞는 줄이 하나도 없어도 세 번 읽고 끝난다`() {
        // given
        every { candidateReader.read(any()) } returns candidates(idCount = 12, players(1L..10L))

        // when
        val actual = sut.read(neededCount = 5, rate = CollectionPlayerCandidateRate()) { false }

        // then
        assertThat(actual.players).isEmpty()
        assertThat(actual.readCount).isEqualTo(3)
        verify(exactly = 3) { candidateReader.read(any()) }
    }

    @Test
    fun `이 틱에서 하나도 맞지 않았으면 하한으로 고른다`() {
        // given
        every { candidateReader.read(any()) } returnsMany
            listOf(
                candidates(idCount = 12, players(1L..10L)),
                candidates(idCount = 200, emptyList()),
                candidates(idCount = 200, emptyList()),
            )

        // when
        sut.read(neededCount = 5, rate = CollectionPlayerCandidateRate()) { false }

        // then
        verifySequence {
            candidateReader.read(12)
            candidateReader.read(200)
            candidateReader.read(200)
        }
    }

    @Test
    fun `같은 플레이어가 두 읽기에 나와도 한 번만 준다`() {
        // given
        every { candidateReader.read(any()) } returnsMany
            listOf(
                candidates(idCount = 12, players(1L..2L)),
                candidates(idCount = 36, players(2L..5L)),
            )

        // when
        val actual = sut.read(neededCount = 5, rate = CollectionPlayerCandidateRate(), isTarget = everyone)

        // then
        assertThat(actual.players.map { it.id }).containsExactly(1L, 2L, 3L, 4L, 5L)
        assertThat(actual.readCount).isEqualTo(2)
    }

    @Test
    fun `필요한 수를 넘겨 주지 않는다`() {
        // given
        every { candidateReader.read(any()) } returns candidates(idCount = 12, players(1L..8L))

        // when
        val rate = CollectionPlayerCandidateRate()
        val actual = sut.read(neededCount = 5, rate = rate, isTarget = everyone)

        // then
        assertThat(actual.players.map { it.id }).containsExactly(1L, 2L, 3L, 4L, 5L)
        assertThat(actual.targetCount).isEqualTo(8)
        assertThat(actual.readCount).isEqualTo(1)
        assertThat(rate.value).isCloseTo(0.85 * 0.95 + (8.0 / 12) * 0.05, within(1e-9))
    }

    @Test
    fun `읽기마다 고른 수와 맞은 수를 비율에 적는다`() {
        // given
        every { candidateReader.read(any()) } returnsMany
            listOf(
                candidates(idCount = 12, players(1L..2L)),
                candidates(idCount = 36, players(3L..5L)),
            )
        val rate = CollectionPlayerCandidateRate()

        // when
        sut.read(neededCount = 5, rate = rate, isTarget = everyone)

        // then
        val afterFirst = 0.85 * 0.95 + (2.0 / 12) * 0.05
        val afterSecond = afterFirst * 0.95 + (3.0 / 36) * 0.05
        assertThat(rate.value).isCloseTo(afterSecond, within(1e-12))
    }

    @Test
    fun `추정값이 실제보다 높아도 다시 읽을 때는 이 틱에서 본 비율로 고른다`() {
        // given
        every { candidateReader.read(any()) } returnsMany
            listOf(
                candidates(idCount = 12, players(1L..2L)),
                candidates(idCount = 36, players(3L..5L)),
            )

        // when
        sut.read(neededCount = 5, rate = CollectionPlayerCandidateRate(), isTarget = everyone)

        // then
        verifySequence {
            candidateReader.read(12)
            candidateReader.read(36)
        }
    }

    @Test
    fun `이 틱에서 본 비율이 추정값보다 높으면 추정값으로 고른다`() {
        // given
        every { candidateReader.read(any()) } returnsMany
            listOf(
                candidates(idCount = 4, players(1L..4L)),
                candidates(idCount = 6, players(5L..5L)),
            )

        // when
        sut.read(neededCount = 5, rate = CollectionPlayerCandidateRate(initial = 0.3), isTarget = everyone)

        // then
        // 첫 읽기 ceil(5 ÷ 0.3 × 2) = 34, 기록 뒤 추정 0.3 × 0.95 + 1.0 × 0.05 = 0.335 → ceil(1 ÷ 0.335 × 2) = 6
        verifySequence {
            candidateReader.read(34)
            candidateReader.read(6)
        }
    }

    @Test
    fun `읽은 횟수를 돌려준다`() {
        // given
        every { candidateReader.read(any()) } returnsMany
            listOf(
                candidates(idCount = 12, players(1L..5L)),
                candidates(idCount = 12, players(1L..2L)),
                candidates(idCount = 36, players(3L..5L)),
            )

        // when
        val once = sut.read(neededCount = 5, rate = CollectionPlayerCandidateRate(), isTarget = everyone)
        val twice = sut.read(neededCount = 5, rate = CollectionPlayerCandidateRate(), isTarget = everyone)

        // then
        assertThat(once.readCount).isEqualTo(1)
        assertThat(twice.readCount).isEqualTo(2)
    }

    @Test
    fun `고른 ID 와 줄이 있던 수와 맞은 수는 읽기들의 합이다`() {
        // given
        every { candidateReader.read(any()) } returnsMany
            listOf(
                candidates(idCount = 12, players(1L..4L)),
                candidates(idCount = 36, players(5L..14L)),
            )

        // when
        val actual = sut.read(neededCount = 5, rate = CollectionPlayerCandidateRate()) { it.id!! in setOf(1L, 2L, 5L, 6L, 7L) }

        // then
        assertThat(actual.idCount).isEqualTo(48)
        assertThat(actual.candidateCount).isEqualTo(14)
        assertThat(actual.targetCount).isEqualTo(5)
        assertThat(actual.players.map { it.id }).containsExactly(1L, 2L, 5L, 6L, 7L)
    }

    @Test
    fun `필요한 수가 없으면 읽지 않는다`() {
        // when
        val actual = sut.read(neededCount = 0, rate = CollectionPlayerCandidateRate(), isTarget = everyone)

        // then
        assertThat(actual.players).isEmpty()
        assertThat(actual.readCount).isZero()
        verify(exactly = 0) { candidateReader.read(any()) }
    }

    private fun candidates(
        idCount: Int,
        players: List<CollectionPlayerEntity>,
    ) = CollectionPlayerCandidates(idCount = idCount, players = players)

    private fun players(ids: LongRange): List<CollectionPlayerEntity> =
        ids.map { id ->
            aCollectionPlayerEntity().withBrawlStarsTag("#P$id").build().also {
                ReflectionTestUtils.setField(it, "id", id)
            }
        }
}
