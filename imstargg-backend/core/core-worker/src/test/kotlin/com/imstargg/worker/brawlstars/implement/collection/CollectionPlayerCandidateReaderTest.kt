package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.CoreWorkerContextTest
import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.JdbcTemplate
import kotlin.random.Random

class CollectionPlayerCandidateReaderTest(
    private val collectionPlayerRepository: CollectionPlayerJpaRepository,
    private val cleanUp: CleanUp,
    private val jdbcTemplate: JdbcTemplate,
) : CoreWorkerContextTest() {
    @BeforeEach
    fun setUp() {
        // ID 를 [1, 최대 ID] 에서 고르므로 운영처럼 1부터 채운다
        jdbcTemplate.execute("TRUNCATE TABLE stats_player RESTART IDENTITY")
    }

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `고른 ID 와 정확히 일치하는 줄만 준다`() {
        // given
        savePlayers(3)
        collectionPlayerRepository.deleteById(2L)
        val sut = sut(listOf(2L, 3L))

        // when
        val actual = sut.read(2)

        // then
        assertThat(actual.idCount).isEqualTo(2)
        assertThat(actual.players.map { it.id }).containsExactly(3L)
    }

    @Test
    fun `빈 구간 뒤의 줄을 대신 주지 않는다`() {
        // given
        savePlayers(10)
        collectionPlayerRepository.deleteAllById((2L..9L).toList())
        val sut = sut(listOf(5L))

        // when
        val actual = sut.read(1)

        // then
        assertThat(actual.idCount).isEqualTo(1)
        assertThat(actual.players).isEmpty()
    }

    @Test
    fun `같은 ID 를 두 번 고르면 한 번으로 친다`() {
        // given
        savePlayers(10)
        val sut = sut(listOf(4L, 4L))

        // when
        val actual = sut.read(2)

        // then
        assertThat(actual.idCount).isEqualTo(1)
        assertThat(actual.players.map { it.id }).containsExactly(4L)
    }

    @Test
    fun `풀이 비었으면 고른 것도 없다`() {
        // given
        val sut = sut(emptyList())

        // when
        val actual = sut.read(5)

        // then
        assertThat(actual.idCount).isZero()
        assertThat(actual.players).isEmpty()
    }

    @Test
    fun `표시와 상태를 가리지 않고 준다`() {
        // given
        collectionPlayerRepository.saveAll(
            listOf(
                aCollectionPlayerEntity().withBrawlStarsTag("#P1").withStatsTarget(false).build(),
                aCollectionPlayerEntity()
                    .withBrawlStarsTag("#P2")
                    .withStatus(CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE)
                    .build(),
                aCollectionPlayerEntity().withBrawlStarsTag("#P3").build(),
            ),
        )
        val sut = sut(listOf(1L, 2L, 3L))

        // when
        val actual = sut.read(3)

        // then
        assertThat(actual.idCount).isEqualTo(3)
        assertThat(actual.players.map { it.id }).containsExactlyInAnyOrder(1L, 2L, 3L)
        assertThat(actual.players.single { it.id == 1L }.statsTarget).isFalse()
        assertThat(actual.players.single { it.id == 2L }.status).isEqualTo(CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE)
    }

    @Test
    fun `ID 차례가 아니라 주입한 Random 으로 섞은 차례로 준다`() {
        // given
        savePlayers(30)
        val swapWithFirst: (Int, Int) -> Int = { from, _ -> from }
        val sut = sut(listOf(12L, 4L, 20L, 8L), swapWithFirst)
        val idOrder = listOf(4L, 8L, 12L, 20L)

        // when
        val actual = sut.read(4).players.map { it.id }

        // then
        assertThat(actual).isEqualTo(idOrder.shuffled(randomReturning(emptyList(), swapWithFirst)))
        assertThat(actual).isNotEqualTo(idOrder)
    }

    private fun savePlayers(count: Int) {
        collectionPlayerRepository.saveAll(
            (1..count).map { aCollectionPlayerEntity().withBrawlStarsTag("#P$it").build() },
        )
    }

    private fun sut(
        chosenIds: List<Long>,
        shuffleIndex: (Int, Int) -> Int = KEEP_ORDER,
    ) = CollectionPlayerCandidateReader(
        collectionPlayerRepository = collectionPlayerRepository,
        random = randomReturning(chosenIds, shuffleIndex),
    )

    /**
     * `nextLong(from, until)` 마다 [ids] 를 차례로 돌려준다(ID 고르기). `nextInt(from, until)`(섞기)은 [shuffleIndex] 로 답한다 —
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
    }
}
