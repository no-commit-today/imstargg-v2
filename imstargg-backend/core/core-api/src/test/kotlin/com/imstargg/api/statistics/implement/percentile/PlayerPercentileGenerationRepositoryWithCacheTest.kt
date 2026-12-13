package com.imstargg.api.statistics.implement.percentile

import com.imstargg.CoreApiContextTest
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileGenerationEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileGenerationJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import io.mockk.every
import io.mockk.mockk
import io.mockk.spyk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

class PlayerPercentileGenerationRepositoryWithCacheTest(
    private val playerPercentileGenerationRepository: PlayerPercentileGenerationRepository,
    private val cleanUp: CleanUp,
    private val generationJpaRepository: PlayerPercentileGenerationJpaRepository,
) : CoreApiContextTest() {
    private lateinit var repository: PlayerPercentileGenerationRepository
    private lateinit var sut: PlayerPercentileGenerationRepositoryWithCache

    @Volatile
    private var now: Instant = Instant.parse("2026-12-13T04:00:00Z")

    @BeforeEach
    fun setUp() {
        cleanUp.all()
        repository = spyk(playerPercentileGenerationRepository)
        val clock = mockk<Clock>()
        every { clock.instant() } answers { now }
        sut =
            PlayerPercentileGenerationRepositoryWithCache(
                playerPercentileGenerationRepository = repository,
                properties = PlayerPercentileProperties(Duration.ofSeconds(60)),
                clock = clock,
            )
    }

    @Test
    fun `세대가 없으면 null 이다`() {
        // when
        val result = sut.findLatest()

        // then
        assertThat(result).isNull()
    }

    @Test
    fun `처음 부르면 가장 새 세대를 읽어 든다`() {
        // given
        val gen = saveGeneration("2026-12-13T02:00:00Z")

        // when
        val result = sut.findLatest()

        // then
        assertThat(result!!.id).isEqualTo(gen.id)
    }

    @Test
    fun `간격 안에서는 DB 를 다시 보지 않는다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        sut.findLatest()
        now = now.plusSeconds(59)

        // when
        sut.findLatest()

        // then
        verify(exactly = 1) { repository.findLatestId() }
    }

    @Test
    fun `간격이 지나도 세대가 그대로면 분포를 다시 읽지 않는다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        sut.findLatest()
        now = now.plusSeconds(60)

        // when
        sut.findLatest()

        // then
        verify(exactly = 2) { repository.findLatestId() }
        verify(exactly = 1) { repository.find(any()) }
    }

    @Test
    fun `간격이 지나 새 세대가 있으면 바꾼다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        sut.findLatest()
        val next = saveGeneration("2026-12-13T03:00:00Z")
        now = now.plusSeconds(60)

        // when
        val result = sut.findLatest()

        // then
        assertThat(result!!.id).isEqualTo(next.id)
    }

    @Test
    fun `세대가 모두 사라지면 든 것을 비운다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        sut.findLatest()
        cleanUp.all()
        now = now.plusSeconds(60)

        // when
        val result = sut.findLatest()

        // then
        assertThat(result).isNull()
    }

    @Test
    fun `읽기가 실패하면 들고 있던 세대로 답하고 다음 간격에 다시 읽는다`() {
        // given
        val gen = saveGeneration("2026-12-13T02:00:00Z")
        sut.findLatest()
        val next = saveGeneration("2026-12-13T03:00:00Z")
        every { repository.findLatestId() } throws IllegalStateException("db down") andThenAnswer { callOriginal() }

        // when
        now = now.plusSeconds(60)
        val failed = sut.findLatest()
        val withinInterval = sut.findLatest()
        now = now.plusSeconds(60)
        val nextInterval = sut.findLatest()

        // then
        assertThat(failed!!.id).isEqualTo(gen.id) // 실패: 앞 세대
        assertThat(withinInterval!!.id).isEqualTo(gen.id) // 간격 안: 다시 보지 않는다
        assertThat(nextInterval!!.id).isEqualTo(next.id) // 다음 간격: 새 세대
    }

    @Test
    fun `첫 읽기가 실패하면 예외 없이 null 이다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        every { repository.findLatestId() } throws IllegalStateException("db down")

        // when
        val result = sut.findLatest()

        // then
        assertThat(result).isNull()
    }

    @Test
    fun `함께 온 요청에 읽기는 한 번이고 나머지는 기다리지 않는다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        val entered = CountDownLatch(1)
        val release = CountDownLatch(1)
        every { repository.find(any()) } answers {
            entered.countDown()
            release.await(5, TimeUnit.SECONDS)
            callOriginal()
        }

        // when
        val first = CompletableFuture.supplyAsync { sut.findLatest() }
        assertThat(entered.await(5, TimeUnit.SECONDS)).isTrue()
        val others = (1..8).map { CompletableFuture.supplyAsync { sut.findLatest() } }

        // then
        // 읽는 중인 요청을 풀기 전에 나머지가 끝난다(기다리지 않는다). 든 세대가 없으므로 null 이다
        assertThat(others.map { it.get(2, TimeUnit.SECONDS) }).containsOnlyNulls()
        release.countDown()
        assertThat(first.get(5, TimeUnit.SECONDS)).isNotNull()
        verify(exactly = 1) { repository.find(any()) }
    }

    @Test
    fun `간격이 음수면 만들지 못한다`() {
        // when
        val thrown =
            catchThrowableOfType(IllegalArgumentException::class.java) {
                PlayerPercentileProperties(Duration.ofSeconds(-1))
            }

        // then
        assertThat(thrown).isNotNull()
    }

    private fun saveGeneration(referenceAt: String): PlayerPercentileGenerationEntity =
        generationJpaRepository.save(
            PlayerPercentileGenerationEntity(
                referenceAt = Instant.parse(referenceAt),
                trophyWindowHours = 168,
                rankedSeasonId = 51,
                rankedWindowHours = 24,
            ),
        )
}
