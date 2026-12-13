package com.imstargg.api.statistics.implement.percentile

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import com.imstargg.CoreApiContextTest
import com.imstargg.api.statistics.domain.percentile.PlayerPercentileGeneration
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileGenerationEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileGenerationJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import io.mockk.every
import io.mockk.mockk
import io.mockk.spyk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowable
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import org.springframework.boot.DefaultApplicationArguments
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.concurrent.AbstractExecutorService
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.TimeUnit

class PlayerPercentileGenerationRepositoryWithCacheTest(
    private val playerPercentileGenerationRepository: PlayerPercentileGenerationRepository,
    private val cleanUp: CleanUp,
    private val generationJpaRepository: PlayerPercentileGenerationJpaRepository,
) : CoreApiContextTest() {
    private lateinit var repository: PlayerPercentileGenerationRepository
    private lateinit var readExecutor: ManualExecutor
    private lateinit var clock: Clock
    private lateinit var sut: PlayerPercentileGenerationRepositoryWithCache

    private var now: Instant = Instant.parse("2026-12-13T04:00:00Z")

    @BeforeEach
    fun setUp() {
        cleanUp.all()
        repository = spyk(playerPercentileGenerationRepository)
        readExecutor = ManualExecutor()
        clock = mockk<Clock>()
        every { clock.instant() } answers { now }
        sut =
            PlayerPercentileGenerationRepositoryWithCache(
                playerPercentileGenerationRepository = repository,
                properties = PlayerPercentileProperties(Duration.ofSeconds(60)),
                clock = clock,
                readExecutor = readExecutor,
            )
    }

    @Test
    fun `한 번도 읽지 않았으면 null 로 답하고 확인 하나를 넘긴다`() {
        // given
        val gen = saveGeneration("2026-12-13T02:00:00Z")

        // when
        val beforeRead = sut.findLatest()
        readExecutor.runAll()
        val afterRead = sut.findLatest()

        // then
        assertThat(beforeRead).isNull()
        assertThat(afterRead!!.id).isEqualTo(gen.id)
    }

    @Test
    fun `세대가 없으면 확인 뒤에도 null 이다`() {
        // given
        sut.findLatest()

        // when
        readExecutor.runAll()
        val result = sut.findLatest()

        // then
        assertThat(result).isNull()
    }

    @Test
    fun `확인이 걸려 있는 동안 여러 번 불러도 더 넘기지 않고 DB 를 읽지 않는다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")

        // when
        val results = (1..9).map { sut.findLatest() }

        // then
        assertThat(results).containsOnlyNulls()
        assertThat(readExecutor.queuedCount()).isEqualTo(1)
        verify(exactly = 0) { repository.findLatestId() }
        verify(exactly = 0) { repository.find(any()) }
    }

    @Test
    fun `간격 안에서는 확인을 넘기지 않고 간격이 지나면 하나 넘긴다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        sut.readLatest()

        // when
        now = now.plusSeconds(59)
        sut.findLatest()
        val withinInterval = readExecutor.queuedCount()
        now = now.plusSeconds(1)
        sut.findLatest()
        sut.findLatest()
        val afterInterval = readExecutor.queuedCount()

        // then
        assertThat(withinInterval).isEqualTo(0)
        assertThat(afterInterval).isEqualTo(1)
    }

    @Test
    fun `새 세대가 생기고 간격이 지나면 확인을 돌리기 전에는 앞 세대이고 돌린 뒤에는 새 세대다`() {
        // given
        val gen = saveGeneration("2026-12-13T02:00:00Z")
        sut.readLatest()
        val next = saveGeneration("2026-12-13T03:00:00Z")
        now = now.plusSeconds(60)

        // when
        val beforeRead = (1..9).map { sut.findLatest() }
        readExecutor.runAll()
        val afterRead = sut.findLatest()

        // then
        assertThat(beforeRead.map { it?.id }).containsOnly(gen.id)
        assertThat(afterRead!!.id).isEqualTo(next.id)
    }

    @Test
    fun `확인이 도는 동안 온 요청은 앞 세대로 답하고 더 넘기지 않는다`() {
        // given
        val gen = saveGeneration("2026-12-13T02:00:00Z")
        sut.readLatest()
        val next = saveGeneration("2026-12-13T03:00:00Z")
        val duringRead = mutableListOf<PlayerPercentileGeneration?>()
        every { repository.find(any()) } answers {
            // 분포를 읽는 자리에서 요청이 온다
            duringRead += sut.findLatest()
            callOriginal()
        }
        now = now.plusSeconds(60)
        sut.findLatest()

        // when
        readExecutor.runAll()

        // then
        assertThat(duringRead.map { it?.id }).containsExactly(gen.id)
        assertThat(readExecutor.queuedCount()).isEqualTo(0)
        assertThat(sut.findLatest()!!.id).isEqualTo(next.id)
    }

    @Test
    fun `간격이 지나도 세대가 그대로면 분포를 다시 읽지 않는다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        sut.readLatest()
        now = now.plusSeconds(60)
        sut.findLatest()

        // when
        readExecutor.runAll()

        // then
        verify(exactly = 2) { repository.findLatestId() }
        verify(exactly = 1) { repository.find(any()) }
    }

    @Test
    fun `세대가 모두 사라지면 확인 뒤에 든 것을 비운다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        sut.readLatest()
        cleanUp.all()
        now = now.plusSeconds(60)
        sut.findLatest()

        // when
        readExecutor.runAll()
        val result = sut.findLatest()

        // then
        assertThat(result).isNull()
    }

    @Test
    fun `읽기가 실패하면 든 세대로 답하고 다음 간격에 다시 넘긴다`() {
        // given
        val gen = saveGeneration("2026-12-13T02:00:00Z")
        sut.readLatest()
        val next = saveGeneration("2026-12-13T03:00:00Z")
        every { repository.findLatestId() } throws IllegalStateException("db down") andThenAnswer { callOriginal() }

        // when
        now = now.plusSeconds(60)
        sut.findLatest()
        readExecutor.runAll()
        val failed = sut.findLatest()
        val queuedWithinInterval = readExecutor.queuedCount()
        now = now.plusSeconds(60)
        sut.findLatest()
        readExecutor.runAll()
        val nextInterval = sut.findLatest()

        // then
        assertThat(failed!!.id).isEqualTo(gen.id) // 실패: 앞 세대
        assertThat(queuedWithinInterval).isEqualTo(0) // 간격 안: 다시 넘기지 않는다
        assertThat(nextInterval!!.id).isEqualTo(next.id) // 다음 간격: 새 세대
    }

    @Test
    fun `첫 읽기가 실패하면 예외 없이 null 이다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        every { repository.findLatestId() } throws IllegalStateException("db down")
        sut.findLatest()

        // when
        val thrown = catchThrowable { readExecutor.runAll() }
        val result = sut.findLatest()

        // then
        assertThat(thrown).isNull()
        assertThat(result).isNull()
    }

    @Test
    fun `실행기가 거절하면 예외 없이 든 세대로 답하고 다음 호출이 다시 넘긴다`() {
        // given
        val gen = saveGeneration("2026-12-13T02:00:00Z")
        sut.readLatest()
        now = now.plusSeconds(60)
        readExecutor.rejecting = true

        // when
        var rejected: PlayerPercentileGeneration? = null
        val thrown = catchThrowable { rejected = sut.findLatest() }
        readExecutor.rejecting = false
        sut.findLatest()

        // then
        assertThat(thrown).isNull()
        assertThat(rejected!!.id).isEqualTo(gen.id)
        assertThat(readExecutor.queuedCount()).isEqualTo(1)
    }

    @Test
    fun `readLatest 는 간격을 따지지 않고 부른 자리에서 읽어 든다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        sut.readLatest()
        val next = saveGeneration("2026-12-13T03:00:00Z")

        // when
        sut.readLatest() // 간격 안이다
        val result = sut.findLatest()

        // then
        assertThat(result!!.id).isEqualTo(next.id)
        assertThat(readExecutor.queuedCount()).isEqualTo(0)
    }

    @Test
    fun `넘겨 둔 확인이 돌기 전에 readLatest 가 읽었으면 그 확인은 번호를 다시 읽지 않는다`() {
        // given
        val gen = saveGeneration("2026-12-13T02:00:00Z")
        sut.findLatest()
        sut.readLatest()

        // when
        readExecutor.runAll()

        // then
        assertThat(sut.findLatest()!!.id).isEqualTo(gen.id)
        verify(exactly = 1) { repository.findLatestId() }
    }

    @Test
    fun `기동 러너를 돌리면 세대가 들려 있다`() {
        // given
        val gen = saveGeneration("2026-12-13T02:00:00Z")

        // when
        sut.run(DefaultApplicationArguments())

        // then
        assertThat(sut.findLatest()!!.id).isEqualTo(gen.id)
        assertThat(readExecutor.queuedCount()).isEqualTo(0)
    }

    @Test
    fun `기동 러너는 읽기가 실패해도 예외를 던지지 않는다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        every { repository.findLatestId() } throws IllegalStateException("db down")

        // when
        val thrown = catchThrowable { sut.run(DefaultApplicationArguments()) }

        // then
        assertThat(thrown).isNull()
        assertThat(sut.findLatest()).isNull()
    }

    @Test
    fun `기동 러너는 시계가 던져도 예외를 던지지 않는다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        every { clock.instant() } throws IllegalStateException("clock down")

        // when
        val thrown = catchThrowable { sut.run(DefaultApplicationArguments()) }

        // then
        assertThat(thrown).isNull()
    }

    @Test
    fun `기동 러너의 읽기가 실패하면 간격 안에서는 확인을 넘기지 않고 간격이 지나면 넘긴다`() {
        // given
        saveGeneration("2026-12-13T02:00:00Z")
        every { repository.findLatestId() } throws IllegalStateException("db down") andThenAnswer { callOriginal() }
        sut.run(DefaultApplicationArguments())

        // when
        now = now.plusSeconds(59)
        sut.findLatest()
        val withinInterval = readExecutor.queuedCount()
        now = now.plusSeconds(1)
        sut.findLatest()
        val afterInterval = readExecutor.queuedCount()

        // then
        assertThat(withinInterval).isEqualTo(0)
        assertThat(afterInterval).isEqualTo(1)
    }

    @Test
    fun `든 세대가 바뀔 때만 새 번호 · 앞 번호 · 읽은 시간을 info 한 줄로 남긴다`() {
        // given
        val logger = LoggerFactory.getLogger(PlayerPercentileGenerationRepositoryWithCache::class.java) as Logger
        val appender = ListAppender<ILoggingEvent>().apply { start() }
        val previousLevel = logger.level
        logger.level = Level.INFO
        logger.addAppender(appender)
        try {
            val gen = saveGeneration("2026-12-13T02:00:00Z")

            // when
            sut.findLatest()
            readExecutor.runAll() // 처음 든다
            now = now.plusSeconds(60)
            sut.findLatest()
            readExecutor.runAll() // 그대로다
            cleanUp.all()
            now = now.plusSeconds(60)
            sut.findLatest()
            readExecutor.runAll() // 세대가 사라져 비운다

            // then
            val lines = appender.list.filter { it.level == Level.INFO }.map { it.formattedMessage }
            assertThat(lines).hasSize(2)
            assertThat(lines[0]).matches(
                Regex.escape("[플레이어 백분위 조회] 든 세대를 바꿨다 - generationId=${gen.id}, previousGenerationId=없음, readMs=") +
                    "\\d+",
            )
            assertThat(lines[1]).matches(
                Regex.escape("[플레이어 백분위 조회] 든 세대를 바꿨다 - generationId=없음, previousGenerationId=${gen.id}, readMs=") +
                    "\\d+",
            )
        } finally {
            logger.detachAppender(appender)
            logger.level = previousLevel
        }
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

    /** 받은 일을 줄에 쌓고, 테스트가 시킬 때만 부른 스레드에서 돌린다 */
    private class ManualExecutor : AbstractExecutorService() {
        private val queued = ArrayDeque<Runnable>()
        var rejecting = false

        fun queuedCount(): Int = queued.size

        fun runAll() {
            while (queued.isNotEmpty()) {
                queued.removeFirst().run()
            }
        }

        override fun execute(command: Runnable) {
            if (rejecting) throw RejectedExecutionException("거절한다")
            queued.addLast(command)
        }

        override fun shutdown() = Unit

        override fun shutdownNow(): List<Runnable> = emptyList()

        override fun isShutdown(): Boolean = false

        override fun isTerminated(): Boolean = false

        override fun awaitTermination(
            timeout: Long,
            unit: TimeUnit,
        ): Boolean = true
    }
}
