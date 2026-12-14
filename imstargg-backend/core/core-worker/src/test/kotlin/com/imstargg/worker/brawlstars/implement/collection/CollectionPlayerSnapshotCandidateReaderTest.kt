package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.CoreWorkerContextTest
import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerSnapshotJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aCollectionPlayerSnapshotEntity
import io.mockk.every
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import kotlin.random.Random

class CollectionPlayerSnapshotCandidateReaderTest(
    private val collectionPlayerRepository: CollectionPlayerJpaRepository,
    private val collectionPlayerSnapshotRepository: CollectionPlayerSnapshotJpaRepository,
    private val cleanUp: CleanUp,
    private val jdbcTemplate: JdbcTemplate,
) : CoreWorkerContextTest() {
    private val receivedAt = Instant.parse("2026-12-10T00:00:00Z")

    @BeforeEach
    fun setUp() {
        // ID 를 [1, 최대 ID] 에서 뽑으므로 운영처럼 1부터 채운다. 31 · 32 는 표시 없는 줄이다
        jdbcTemplate.execute("TRUNCATE TABLE stats_player RESTART IDENTITY")
        collectionPlayerRepository.saveAll(
            (1..32).map {
                aCollectionPlayerEntity()
                    .withBrawlStarsTag("#P$it")
                    .withStatus(
                        if (it == 5) CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE else CollectionPlayerStatus.ACTIVE,
                    ).withStatsTarget(it !in NOT_STATS_TARGET_IDS)
                    .build()
            },
        )
        collectionPlayerSnapshotRepository.saveAll(
            listOf(
                aCollectionPlayerSnapshotEntity().withCollectionPlayerId(1).withReceivedAt(receivedAt).build(),
                aCollectionPlayerSnapshotEntity()
                    .withCollectionPlayerId(2)
                    .withReceivedAt(receivedAt.plusSeconds(60))
                    .build(),
                aCollectionPlayerSnapshotEntity().withCollectionPlayerId(5).withReceivedAt(receivedAt).build(),
            ),
        )
    }

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `뽑은 ID 의 태그와 받은 시각을 준다`() {
        // given
        val sut = sut(listOf(1L, 2L))

        // when
        val actual = sut.read(2)

        // then
        assertThat(actual.candidates).hasSize(2)
        assertThat(actual.candidates.associate { it.collectionPlayerId to it.brawlStarsTag })
            .containsEntry(1L, "#P1")
            .containsEntry(2L, "#P2")
        assertThat(actual.candidates.associate { it.collectionPlayerId to it.receivedAt })
            .containsEntry(1L, receivedAt)
            .containsEntry(2L, receivedAt.plusSeconds(60))
    }

    @Test
    fun `스냅샷이 없는 후보는 받은 시각이 없다`() {
        // given
        val sut = sut(listOf(3L))

        // when
        val actual = sut.read(1)

        // then
        assertThat(actual.candidates).hasSize(1)
        assertThat(actual.candidates.single().collectionPlayerId).isEqualTo(3L)
        assertThat(actual.candidates.single().receivedAt).isNull()
    }

    @Test
    fun `상태를 가리지 않는다`() {
        // given
        val sut = sut(listOf(5L, 6L))

        // when
        val actual = sut.read(2)

        // then
        assertThat(actual.candidates.map { it.collectionPlayerId }).containsExactlyInAnyOrder(5L, 6L)
    }

    @Test
    fun `풀에 없는 ID 는 빠진다`() {
        // given
        collectionPlayerRepository.deleteById(7L)
        val sut = sut(listOf(7L, 8L))

        // when
        val actual = sut.read(2)

        // then
        assertThat(actual.candidates.map { it.collectionPlayerId }).containsExactly(8L)
    }

    @Test
    fun `뽑은 ID 가 모두 풀에 없으면 후보가 없다`() {
        // given
        collectionPlayerRepository.deleteAllById(listOf(7L, 8L))
        val sut = sut(listOf(7L, 8L))

        // when
        val actual = sut.read(2)

        // then
        assertThat(actual.candidates).isEmpty()
        assertThat(actual.idCount).isEqualTo(2)
    }

    @Test
    fun `같은 ID 를 두 번 뽑아도 후보는 하나다`() {
        // given
        val sut = sut(listOf(9L, 9L, 10L))

        // when
        val actual = sut.read(3)

        // then
        assertThat(actual.candidates.map { it.collectionPlayerId }).containsExactlyInAnyOrder(9L, 10L)
    }

    @Test
    fun `후보는 ID 차례가 아니라 주입한 Random 으로 섞은 차례로 준다`() {
        // given
        val swapWithFirst: (Int, Int) -> Int = { from, _ -> from }
        val sut = sut(listOf(12L, 4L, 20L, 8L), swapWithFirst)
        val idOrder = listOf(4L, 8L, 12L, 20L)

        // when
        val actual = sut.read(4).candidates.map { it.collectionPlayerId }

        // then
        assertThat(actual).isEqualTo(idOrder.shuffled(randomReturning(emptyList(), swapWithFirst)))
        assertThat(actual).isNotEqualTo(idOrder)
    }

    @Test
    fun `풀이 비어 있으면 빈 목록이다`() {
        // given
        jdbcTemplate.execute("TRUNCATE TABLE stats_player RESTART IDENTITY")
        val sut = sut(emptyList())

        // when
        val actual = sut.read(5)

        // then
        assertThat(actual.candidates).isEmpty()
        assertThat(actual.idCount).isEqualTo(0)
    }

    @Test
    fun `고른 ID 의 수를 준다`() {
        // given
        val sut = sut(listOf(9L, 9L, 10L, 13L))

        // when
        val actual = sut.read(4)

        // then
        assertThat(actual.idCount).isEqualTo(3)
    }

    @Test
    fun `표시 없는 줄은 후보가 아니다`() {
        // given
        val sut = sut(listOf(31L, 32L))

        // when
        val actual = sut.read(2)

        // then
        assertThat(actual.candidates).isEmpty()
        assertThat(actual.idCount).isEqualTo(2)
    }

    @Test
    fun `표시된 줄과 표시 없는 줄이 섞이면 표시된 줄만 후보다`() {
        // given
        val sut = sut(listOf(31L, 14L))

        // when
        val actual = sut.read(2)

        // then
        assertThat(actual.candidates.map { it.collectionPlayerId }).containsExactly(14L)
        assertThat(actual.idCount).isEqualTo(2)
    }

    @Test
    fun `표시 없는 줄의 스냅샷은 조회하지 않는다`() {
        // given
        collectionPlayerSnapshotRepository.save(
            aCollectionPlayerSnapshotEntity().withCollectionPlayerId(31L).withReceivedAt(receivedAt).build(),
        )
        val queriedIds = slot<Collection<Long>>()
        val snapshotRepository = mockk<CollectionPlayerSnapshotJpaRepository>()
        every { snapshotRepository.findAllByCollectionPlayerIdIn(capture(queriedIds)) } answers {
            collectionPlayerSnapshotRepository.findAllByCollectionPlayerIdIn(queriedIds.captured)
        }
        val sut = sut(listOf(31L, 1L), snapshotRepository = snapshotRepository)

        // when
        val actual = sut.read(2)

        // then
        assertThat(queriedIds.captured).containsExactly(1L)
        assertThat(actual.candidates.map { it.collectionPlayerId }).containsExactly(1L)
        assertThat(actual.candidates.single().receivedAt).isEqualTo(receivedAt)
    }

    @Test
    fun `표시된 줄이 없으면 스냅샷을 조회하지 않는다`() {
        // given
        val snapshotRepository = mockk<CollectionPlayerSnapshotJpaRepository>()
        val sut = sut(listOf(31L), snapshotRepository = snapshotRepository)

        // when
        val actual = sut.read(1)

        // then
        assertThat(actual.candidates).isEmpty()
        verify(exactly = 0) { snapshotRepository.findAllByCollectionPlayerIdIn(any()) }
    }

    @Test
    fun `풀 테이블의 줄이 바뀌지 않는다`() {
        // given
        val before = snapshotOfPool()
        val sut = sut(listOf(1L, 3L, 5L, 11L, 31L))

        // when
        sut.read(5)

        // then
        assertThat(snapshotOfPool()).isEqualTo(before)
    }

    private fun snapshotOfPool() =
        collectionPlayerRepository.findAll().sortedBy { it.id }.map {
            listOf(it.id, it.brawlStarsTag, it.status, it.statsTarget, it.createdAt, it.updatedAt)
        }

    private fun sut(
        drawnIds: List<Long>,
        shuffleIndex: (Int, Int) -> Int = KEEP_ORDER,
        snapshotRepository: CollectionPlayerSnapshotJpaRepository = collectionPlayerSnapshotRepository,
    ) = CollectionPlayerSnapshotCandidateReader(
        candidateReader =
            CollectionPlayerCandidateReader(
                collectionPlayerRepository = collectionPlayerRepository,
                random = randomReturning(drawnIds, shuffleIndex),
            ),
        collectionPlayerSnapshotRepository = snapshotRepository,
    )

    /**
     * `nextLong(from, until)` 마다 [ids] 를 차례로 돌려준다(ID 뽑기). `nextInt(from, until)`(섞기)은 [shuffleIndex] 로 답한다 —
     * 기본값은 `until - 1` 이라 섞어도 차례가 그대로다. 다른 호출은 쓰지 않으므로 막는다.
     */
    private fun randomReturning(
        ids: List<Long>,
        shuffleIndex: (Int, Int) -> Int = KEEP_ORDER,
    ): Random {
        val iterator = ids.iterator()
        return object : Random() {
            override fun nextBits(bitCount: Int): Int = throw UnsupportedOperationException()

            override fun nextLong(
                from: Long,
                until: Long,
            ): Long = iterator.next().also { require(it in from until until) { "id=$it 가 [$from, $until) 밖이다" } }

            override fun nextInt(
                from: Int,
                until: Int,
            ): Int = shuffleIndex(from, until).also { require(it in from until until) { "index=$it 가 [$from, $until) 밖이다" } }
        }
    }

    private companion object {
        val KEEP_ORDER: (Int, Int) -> Int = { _, until -> until - 1 }
        val NOT_STATS_TARGET_IDS = setOf(31, 32)
    }
}
