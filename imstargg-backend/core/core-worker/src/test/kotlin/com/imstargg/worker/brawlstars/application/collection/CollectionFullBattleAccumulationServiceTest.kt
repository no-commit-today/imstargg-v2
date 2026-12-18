package com.imstargg.worker.brawlstars.application.collection

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattle
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleLog
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailureClassifier
import com.imstargg.worker.brawlstars.implement.collection.CollectionBattleAggregator
import com.imstargg.worker.brawlstars.implement.collection.CollectionBattleRetryableAggregator
import com.imstargg.worker.brawlstars.implement.collection.CollectionFullBattleLogReader
import com.imstargg.worker.brawlstars.implement.collection.CollectionFullBattleRetryingWriter
import com.imstargg.worker.brawlstars.implement.collection.CollectionFullBattleScheduleProperties
import com.imstargg.worker.brawlstars.implement.collection.CollectionFullBattleWriteFailedException
import com.imstargg.worker.brawlstars.implement.collection.CollectionFullBattleWriteResult
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerStatusUpdater
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerTargetReader
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerTargets
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceAutoRegistrar
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceChecker
import io.mockk.every
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.dao.InvalidDataAccessResourceUsageException
import org.springframework.dao.QueryTimeoutException
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.test.util.ReflectionTestUtils
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.util.concurrent.Executor
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference

/**
 * 전체 수집의 한 틱을 컨텍스트 없이 고정한다. 뽑기 · 호출 · 저장은 mockk 로 쥐고, 분류기는 예외를 뜻으로 바꾸기만 하므로
 * 실제 것을 쓴다(점검 등록만 mockk). 실행기는 바로 도는 것과 붙잡아 두는 것을 쓴다 — 스레드도 기다림도 없다.
 */
class CollectionFullBattleAccumulationServiceTest {
    private val targetReader = mockk<CollectionPlayerTargetReader>()
    private val logReader = mockk<CollectionFullBattleLogReader>()
    private val retryingWriter = mockk<CollectionFullBattleRetryingWriter>()
    private val statusUpdater = mockk<CollectionPlayerStatusUpdater>(relaxUnitFun = true)
    private val maintenanceChecker = mockk<BrawlStarsApiMaintenanceChecker>()
    private val maintenanceAutoRegistrar = mockk<BrawlStarsApiMaintenanceAutoRegistrar>(relaxUnitFun = true)
    private val now = AtomicReference(Instant.parse("2026-12-14T03:00:00Z"))

    private val immediateExecutor = Executor { it.run() }

    // 넘긴 일을 담아만 둔다. 테스트가 직접 run() 해 앞 틱이 아직 돌고 있는 때를 만든다
    private val heldTasks = mutableListOf<Runnable>()
    private val holdingExecutor = Executor { heldTasks += it }

    // 서비스 로거는 테스트 JVM 전체가 함께 쓰므로 테스트마다 붙이고 떼어 낸다
    private val serviceLogger = LoggerFactory.getLogger(CollectionFullBattleAccumulationService::class.java) as Logger
    private val logAppender = ListAppender<ILoggingEvent>()
    private var previousLevel: Level? = null

    @BeforeEach
    fun setUp() {
        previousLevel = serviceLogger.level
        serviceLogger.level = Level.INFO
        logAppender.start()
        serviceLogger.addAppender(logAppender)
        every { maintenanceChecker.isUnderMaintenance() } returns false
        every { logReader.read(any()) } returns battleLog(battleCount = 0)
        every { retryingWriter.write(any()) } returns CollectionFullBattleWriteResult(insertedCount = 0, retryCount = 0)
    }

    @AfterEach
    fun tearDown() {
        serviceLogger.detachAppender(logAppender)
        serviceLogger.level = previousLevel
    }

    @Test
    fun `ACTIVE 이기만 하면 대상이라는 조건으로 뽑는다`() {
        // given
        val sut = service()
        val isTarget = slot<(CollectionPlayerEntity) -> Boolean>()
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = capture(isTarget)) } returns targets(players(1L..1L))

        // when
        sut.accumulate()

        // then
        verify(exactly = 1) { targetReader.read(neededCount = 1, rate = any(), isTarget = any()) }
        val condition = isTarget.captured
        assertThat(condition(entity(statsTarget = false, status = CollectionPlayerStatus.ACTIVE))).isTrue()
        assertThat(condition(entity(statsTarget = true, status = CollectionPlayerStatus.ACTIVE))).isTrue()
        assertThat(condition(entity(statsTarget = true, status = CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE))).isFalse()
        assertThat(condition(entity(statsTarget = false, status = CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE))).isFalse()
    }

    @Test
    fun `받은 전투를 저장기에 넘기고 받은 수와 넣은 수를 센다`() {
        // given
        val sut = service()
        val log = battleLog(battleCount = 3)
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns targets(players(1L..1L))
        every { logReader.read("#P1") } returns log
        every { retryingWriter.write(log.battles) } returns CollectionFullBattleWriteResult(insertedCount = 2, retryCount = 1)

        // when
        sut.accumulate()
        now.set(now.get().plusMillis(300_250))

        // then
        verify(exactly = 1) { retryingWriter.write(log.battles) }
        sut.logSummary()
        assertThat(summaryLine()).isEqualTo(
            "[전체 전투 수집] 요약" +
                " ticks=1 skippedTicks=0 maintenanceTicks=0 firstReadShortageTicks=0 shortageTicks=0 failedTicks=0" +
                " requests=1 notFound=0 tooManyRequests=0 underMaintenance=0 failed=0 writeFailed=0" +
                " receivedBattles=3 unbuildableBattles=0 insertedBattles=2 retries=1" +
                " candidateIds=2 candidatePlayers=2 targetPlayers=1 targetRate=0.50 elapsedMs=300250",
        )
    }

    @Test
    fun `404 면 전투 기록 없음으로 표시하고 404 로 센다`() {
        // given
        val sut = service()
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns targets(players(7L..7L))
        every { logReader.read("#P7") } throws clientError(HttpStatus.NOT_FOUND)

        // when
        sut.accumulate()

        // then
        verify(exactly = 1) { statusUpdater.markBattleLogUnavailable(7L) }
        verify(exactly = 0) { retryingWriter.write(any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains(" requests=1 ", " notFound=1 ", " failed=0 ")
    }

    @Test
    fun `429 면 따로 세고 상태를 바꾸지 않으며 남은 플레이어를 부르지 않는다`() {
        // given
        val sut = service(playerCount = 2)
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns targets(players(1L..2L))
        every { logReader.read("#P1") } throws clientError(HttpStatus.TOO_MANY_REQUESTS)

        // when
        sut.accumulate()

        // then
        verify(exactly = 0) { logReader.read("#P2") }
        verify(exactly = 0) { statusUpdater.markBattleLogUnavailable(any()) }
        verify(exactly = 0) { maintenanceAutoRegistrar.register() }
        sut.logSummary()
        assertThat(summaryLine()).contains(" requests=1 ", " tooManyRequests=1 ", " failed=0 ")
    }

    @Test
    fun `만들 수 없던 전투의 수를 센다`() {
        // given
        val sut = service()
        val log = battleLog(battleCount = 23, unbuildableCount = 2)
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns targets(players(1L..1L))
        every { logReader.read("#P1") } returns log
        every { retryingWriter.write(log.battles) } returns CollectionFullBattleWriteResult(insertedCount = 23, retryCount = 0)

        // when
        sut.accumulate()

        // then
        sut.logSummary()
        assertThat(summaryLine()).contains(" receivedBattles=23 unbuildableBattles=2 insertedBattles=23 ")
    }

    @Test
    fun `뽑기가 던지면 실패한 틱으로 세고 다음 틱이 돈다`() {
        // given
        val sut = service()
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } throws RuntimeException("db down") andThen
            targets(players(1L..1L))
        sut.accumulate()

        // when
        sut.accumulate()

        // then
        verify(exactly = 2) { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) }
        verify(exactly = 1) { logReader.read("#P1") }
        sut.logSummary()
        assertThat(summaryLine()).contains("ticks=1 ", " failedTicks=1 ", " requests=1 ")
    }

    @Test
    fun `점검을 받으면 남은 플레이어를 부르지 않는다`() {
        // given
        val sut = service(playerCount = 2)
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns targets(players(1L..2L))
        every { logReader.read("#P1") } throws
            HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "Service Unavailable", HttpHeaders(), ByteArray(0), null)
        sut.accumulate()
        // 분류기가 점검을 등록했으므로 다음 틱은 사전 확인이 막는다
        every { maintenanceChecker.isUnderMaintenance() } returns true

        // when
        sut.accumulate()

        // then
        verify(exactly = 1) { maintenanceAutoRegistrar.register() }
        verify(exactly = 0) { logReader.read("#P2") }
        verify(exactly = 1) { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains("ticks=1 ", " maintenanceTicks=1 ", " requests=1 ", " underMaintenance=1 ", " failed=0 ")
    }

    @Test
    fun `저장이 던지면 쓰기 실패로 세고 틱이 끝난다`() {
        // given - 재시도를 다 쓴 실패와 재시도하지 않는 DB 오류
        val sut = service(playerCount = 2)
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns targets(players(1L..2L))
        every { logReader.read("#P1") } returns battleLog(battleCount = 4, unbuildableCount = 1)
        every { logReader.read("#P2") } returns battleLog(battleCount = 5)
        every { retryingWriter.write(any()) } throws
            CollectionFullBattleWriteFailedException(retryCount = 2, cause = DataIntegrityViolationException("duplicate key")) andThenThrows
            InvalidDataAccessResourceUsageException("bad sql")

        // when
        sut.accumulate()

        // then
        verify(exactly = 2) { retryingWriter.write(any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains(
            "ticks=1 ",
            " failedTicks=0 ",
            " requests=2 ",
            " failed=0 writeFailed=2 ",
            " receivedBattles=9 unbuildableBattles=1 insertedBattles=0 retries=2 ",
        )
    }

    @Test
    fun `앞 틱이 돌고 있으면 그 틱은 넘기고 넘긴 틱으로 센다`() {
        // given
        val sut = service(executor = holdingExecutor)
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns targets(players(1L..1L))
        sut.accumulate()

        // when
        sut.accumulate()
        sut.accumulate()

        // then
        assertThat(heldTasks).hasSize(1)
        heldTasks.single().run()
        verify(exactly = 1) { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains("ticks=1 skippedTicks=2 ")
    }

    @Test
    fun `틱이 끝나면 다음 틱이 돈다`() {
        // given - 둘째 틱은 예외로 끝난다
        val sut = service(executor = holdingExecutor)
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns
            targets(players(1L..1L)) andThenThrows RuntimeException("db down") andThen targets(players(2L..2L))
        sut.accumulate()
        heldTasks[0].run()
        sut.accumulate()
        heldTasks[1].run()

        // when
        sut.accumulate()

        // then
        assertThat(heldTasks).hasSize(3)
        heldTasks[2].run()
        verify(exactly = 3) { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains("ticks=2 skippedTicks=0 ", " failedTicks=1 ")
    }

    @Test
    fun `실행기가 일을 받지 못하면 다음 틱이 막히지 않는다`() {
        // given
        val submissions = AtomicInteger(0)
        val rejectingOnceExecutor =
            Executor { task ->
                if (submissions.incrementAndGet() == 1) throw RejectedExecutionException("shutting down")
                task.run()
            }
        val sut = service(executor = rejectingOnceExecutor)
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns targets(players(1L..1L))
        val rejected = catchThrowableOfType(RejectedExecutionException::class.java) { sut.accumulate() }
        assertThat(rejected).isNotNull()

        // when
        sut.accumulate()

        // then
        verify(exactly = 1) { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains("ticks=1 skippedTicks=0 ", " failedTicks=1 ")
    }

    @Test
    fun `받은 플레이어가 없으면 호출 없이 끝난다`() {
        // given
        val sut = service()
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns
            CollectionPlayerTargets(players = emptyList(), idCount = 9, candidateCount = 7, targetCount = 0, readCount = 3)

        // when
        sut.accumulate()

        // then
        verify(exactly = 0) { logReader.read(any()) }
        verify(exactly = 0) { retryingWriter.write(any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains(
            "ticks=1 ",
            " firstReadShortageTicks=1 shortageTicks=1 failedTicks=0 ",
            " requests=0 ",
            " candidateIds=9 candidatePlayers=7 targetPlayers=0 targetRate=0.00",
        )
    }

    @Test
    fun `통계 수집의 저장기를 부르지 않는다`() {
        // when
        val dependencies =
            CollectionFullBattleAccumulationService::class.java.declaredConstructors
                .flatMap { it.parameterTypes.toList() }

        // then
        assertThat(dependencies)
            .contains(CollectionFullBattleRetryingWriter::class.java)
            .doesNotContain(CollectionBattleAggregator::class.java, CollectionBattleRetryableAggregator::class.java)
    }

    @Test
    fun `503 을 받고 점검 등록이 던져도 점검으로 세고 남은 플레이어를 부르지 않는다`() {
        // given
        val sut = service(playerCount = 2)
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns targets(players(1L..2L))
        every { logReader.read("#P1") } throws
            HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "Service Unavailable", HttpHeaders(), ByteArray(0), null)
        every { maintenanceAutoRegistrar.register() } throws QueryTimeoutException("lock timeout")

        // when
        sut.accumulate()

        // then
        verify(exactly = 1) { maintenanceAutoRegistrar.register() }
        verify(exactly = 0) { logReader.read("#P2") }
        sut.logSummary()
        assertThat(summaryLine()).contains(" requests=1 ", " underMaintenance=1 failed=0 ")
    }

    @Test
    fun `404 를 받고 상태를 바꾸지 못하면 실패로 센다`() {
        // given
        val sut = service()
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns targets(players(7L..7L))
        every { logReader.read("#P7") } throws clientError(HttpStatus.NOT_FOUND)
        every { statusUpdater.markBattleLogUnavailable(7L) } throws QueryTimeoutException("lock timeout")

        // when
        sut.accumulate()

        // then
        sut.logSummary()
        assertThat(summaryLine()).contains(" requests=1 notFound=0 ", " failed=1 ")
    }

    @Test
    fun `요약을 남기지 않은 구간은 다음 요약의 경과 시간에 든다`() {
        // given - 모은 것 없이 5분, 그 뒤 한 틱을 돌고 5분
        val sut = service()
        now.set(now.get().plusSeconds(300))
        sut.logSummary()
        every { maintenanceChecker.isUnderMaintenance() } returns true
        sut.accumulate()
        now.set(now.get().plusSeconds(300))

        // when
        sut.logSummary()

        // then
        assertThat(summaryLine()).endsWith(" targetRate=- elapsedMs=600000")
    }

    @Test
    fun `인터럽트되면 남은 플레이어를 부르지 않는다`() {
        // given - 첫 플레이어의 저장 중에 인터럽트 표시가 선다
        val sut = service(playerCount = 2)
        every { targetReader.read(neededCount = any(), rate = any(), isTarget = any()) } returns targets(players(1L..2L))
        every { retryingWriter.write(any()) } answers {
            Thread.currentThread().interrupt()
            CollectionFullBattleWriteResult(insertedCount = 0, retryCount = 0)
        }

        // when
        try {
            sut.accumulate()
        } finally {
            // 표시를 지운다 — 남기면 같은 스레드의 다음 테스트로 샌다
            Thread.interrupted()
        }

        // then
        verify(exactly = 1) { logReader.read("#P1") }
        verify(exactly = 0) { logReader.read("#P2") }
        sut.logSummary()
        assertThat(summaryLine()).contains(" failedTicks=0 requests=1 ")
    }

    private fun service(
        playerCount: Int = 1,
        executor: Executor = immediateExecutor,
    ) = CollectionFullBattleAccumulationService(
        properties = CollectionFullBattleScheduleProperties(playerCount = playerCount),
        targetReader = targetReader,
        logReader = logReader,
        retryingWriter = retryingWriter,
        statusUpdater = statusUpdater,
        maintenanceChecker = maintenanceChecker,
        failureClassifier = BrawlStarsApiFailureClassifier(maintenanceAutoRegistrar),
        executor = executor,
        clock = clockReading(now),
    )

    private fun summaryLine(): String =
        logAppender.list
            .map { it.formattedMessage }
            .single { it.startsWith("[전체 전투 수집] 요약") }

    private fun targets(players: List<CollectionPlayerEntity>) =
        CollectionPlayerTargets(
            players = players,
            idCount = players.size * 2,
            candidateCount = players.size * 2,
            targetCount = players.size,
            readCount = 1,
        )

    private fun players(ids: LongRange): List<CollectionPlayerEntity> =
        ids.map { id ->
            aCollectionPlayerEntity().withBrawlStarsTag("#P$id").build().also {
                ReflectionTestUtils.setField(it, "id", id)
            }
        }

    private fun entity(
        statsTarget: Boolean,
        status: CollectionPlayerStatus,
    ) = aCollectionPlayerEntity().withStatsTarget(statsTarget).withStatus(status).build()

    // 전투의 내용은 이 서비스가 보지 않는다 — 수와 그대로 넘기는지만 본다
    private fun battleLog(
        battleCount: Int,
        unbuildableCount: Int = 0,
    ) = CollectionFullBattleLog(
        battles = List(battleCount) { mockk<CollectionFullBattle>() },
        unbuildableCount = unbuildableCount,
    )

    private fun clientError(status: HttpStatus): HttpClientErrorException =
        HttpClientErrorException.create(status, status.reasonPhrase, HttpHeaders(), ByteArray(0), null)

    /** [now] 에 정해 둔 시각을 읽는다. 값을 바꿔 시간이 흐른 것을 흉내 낸다. */
    private fun clockReading(now: AtomicReference<Instant>): Clock =
        object : Clock() {
            override fun getZone(): ZoneId = ZoneOffset.UTC

            override fun withZone(zone: ZoneId): Clock = this

            override fun instant(): Instant = now.get()
        }
}
