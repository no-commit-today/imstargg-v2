package com.imstargg.worker.brawlstars.application.collection

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotCandidate
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotRefreshResult
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotWrite
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerSnapshotCandidateRead
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerSnapshotCandidateReader
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerSnapshotRefreshScheduleProperties
import com.imstargg.worker.brawlstars.implement.collection.CollectionPlayerSnapshotRefresher
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceChecker
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executor
import java.util.concurrent.Executors
import java.util.concurrent.Semaphore
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference

class CollectionPlayerSnapshotRefreshServiceTest {
    private val now = Instant.parse("2026-12-10T00:00:00Z")
    private val properties = CollectionPlayerSnapshotRefreshScheduleProperties()
    private val candidateReader = mockk<CollectionPlayerSnapshotCandidateReader>()
    private val refresher = mockk<CollectionPlayerSnapshotRefresher>()
    private val maintenanceChecker = mockk<BrawlStarsApiMaintenanceChecker>()

    // 서비스가 넘긴 일이 끝나면(끝난 뒤 running 을 되돌린 다음) 허가가 하나 생긴다 — 잠들지 않고 일의 끝을 기다린다
    private val realExecutor = Executors.newVirtualThreadPerTaskExecutor()
    private val batchDone = Semaphore(0)
    private val executor =
        Executor { task ->
            realExecutor.execute {
                try {
                    task.run()
                } finally {
                    batchDone.release()
                }
            }
        }

    // 새로 받기를 막아 두는 문. 테스트가 실패해도 남은 스레드가 풀리도록 뒤처리에서 연다
    private val gate = CountDownLatch(1)

    private val sut =
        CollectionPlayerSnapshotRefreshService(
            properties = properties,
            candidateReader = candidateReader,
            refresher = refresher,
            maintenanceChecker = maintenanceChecker,
            clock = Clock.fixed(now, ZoneOffset.UTC),
            executor = executor,
        )

    // 서비스 로거는 테스트 JVM 전체가 함께 쓰므로 테스트마다 붙이고 떼어 낸다
    private val serviceLogger = LoggerFactory.getLogger(CollectionPlayerSnapshotRefreshService::class.java) as Logger
    private val logAppender = ListAppender<ILoggingEvent>()
    private var previousLevel: Level? = null

    @BeforeEach
    fun setUp() {
        previousLevel = serviceLogger.level
        serviceLogger.level = Level.INFO
        logAppender.start()
        serviceLogger.addAppender(logAppender)
        every { maintenanceChecker.isUnderMaintenance() } returns false
    }

    @AfterEach
    fun tearDown() {
        gate.countDown()
        realExecutor.shutdownNow()
        realExecutor.awaitTermination(5, TimeUnit.SECONDS)
        serviceLogger.detachAppender(logAppender)
        serviceLogger.level = previousLevel
    }

    @Test
    fun `틱은 일을 넘기고 바로 돌아온다`() {
        // given
        val callerThread = Thread.currentThread()
        val readerThread = AtomicReference<Thread>()
        val entered = CountDownLatch(1)
        val finished = AtomicBoolean(false)
        every { candidateReader.read(any()) } answers {
            readerThread.set(Thread.currentThread())
            read(listOf(candidate(1, null)))
        }
        every { refresher.refresh(any()) } answers {
            try {
                entered.countDown()
                gate.await(10, TimeUnit.SECONDS)
                fetched()
            } finally {
                finished.set(true)
            }
        }

        // when
        sut.refresh()

        // then
        assertThat(finished.get()).isFalse()
        assertThat(entered.await(5, TimeUnit.SECONDS)).isTrue()
        assertThat(readerThread.get()).isNotSameAs(callerThread)
        gate.countDown()
        awaitBatch()
        assertThat(finished.get()).isTrue()
    }

    @Test
    fun `앞 틱의 일이 돌고 있으면 새로 고르지 않는다`() {
        // given
        val entered = CountDownLatch(1)
        every { candidateReader.read(any()) } returns read(listOf(candidate(1, null)))
        every { refresher.refresh(any()) } answers {
            entered.countDown()
            gate.await(10, TimeUnit.SECONDS)
            fetched()
        }
        sut.refresh()
        assertThat(entered.await(5, TimeUnit.SECONDS)).isTrue()

        // when
        sut.refresh()
        sut.refresh()

        // then
        gate.countDown()
        awaitBatch()
        verify(exactly = 1) { candidateReader.read(any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains(" skippedTicks=2 ")
    }

    @Test
    fun `풀리면 다시 고른다`() {
        // given
        every { candidateReader.read(any()) } returns read(listOf(candidate(1, null)))
        every { refresher.refresh(any()) } returns fetched()
        sut.refresh()
        awaitBatch()

        // when
        sut.refresh()

        // then
        awaitBatch()
        verify(exactly = 2) { candidateReader.read(any()) }
        verify(exactly = 2) { refresher.refresh(any()) }
    }

    @Test
    fun `점검 중이면 고르지 않는다`() {
        // given
        every { maintenanceChecker.isUnderMaintenance() } returns true

        // when
        sut.refresh()

        // then
        awaitBatch()
        verify(exactly = 0) { candidateReader.read(any()) }
        verify(exactly = 0) { refresher.refresh(any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains(" maintenanceTicks=1")
    }

    @Test
    fun `첫 틱은 쓸 수 있는 후보의 목표를 처음 비율로 나눈 수만큼 ID 를 고른다`() {
        // given
        every { candidateReader.read(any()) } returns read(emptyList())

        // when
        sut.refresh()

        // then
        awaitBatch()
        // ceil(ceil(5 × 10 × 0.87) ÷ 0.87) = ceil(44 ÷ 0.87) = 51
        verify(exactly = 1) { candidateReader.read(51) }
    }

    @Test
    fun `쓸 수 있는 후보가 줄면 다음 틱에 더 많이 뽑는다`() {
        // given
        val idCounts = mutableListOf<Int>()
        every { candidateReader.read(capture(idCounts)) } answers {
            val idCount = firstArg<Int>()
            read((1L..idCount / 2).map { candidate(it, null) }, idCount = idCount)
        }
        every { refresher.refresh(any()) } returns fetched()

        // when
        repeat(5) {
            sut.refresh()
            awaitBatch()
        }

        // then
        assertThat(idCounts).hasSize(5)
        assertThat(idCounts.first()).isEqualTo(51)
        assertThat(idCounts.zipWithNext()).allSatisfy { (before, after) -> assertThat(after).isGreaterThan(before) }
    }

    @Test
    fun `고르는 ID 는 playerCount 와 candidateMultiplier 를 곱한 수의 10배를 넘지 않는다`() {
        // given
        val idCounts = mutableListOf<Int>()
        every { candidateReader.read(capture(idCounts)) } answers { read(emptyList(), idCount = firstArg()) }

        // when
        repeat(80) {
            sut.refresh()
            awaitBatch()
        }

        // then
        assertThat(idCounts).hasSize(80).allSatisfy { assertThat(it).isLessThanOrEqualTo(500) }
        assertThat(idCounts.last()).isEqualTo(500)
    }

    @Test
    fun `요약에 고른 ID 의 수가 실린다`() {
        // given
        every { candidateReader.read(any()) } returns
            read(emptyList(), idCount = 51) andThen read(listOf(candidate(1, null)), idCount = 52)
        every { refresher.refresh(any()) } returns fetched()
        sut.refresh()
        awaitBatch()
        sut.refresh()
        awaitBatch()

        // when
        sut.logSummary()

        // then
        assertThat(summaryLine()).contains(" candidateIds=103 candidates=1 ")
    }

    @Test
    fun `후보 가운데 아직 받지 않은 것과 오래된 것부터 받는다`() {
        // given
        every { candidateReader.read(any()) } returns
            read(
                listOf(
                    candidate(1, now.minus(Duration.ofDays(1))),
                    candidate(2, null),
                    candidate(3, now.minus(Duration.ofDays(9))),
                    candidate(4, now.minus(Duration.ofDays(2))),
                    candidate(5, null),
                    candidate(6, now.minus(Duration.ofDays(5))),
                    candidate(7, now.minus(Duration.ofHours(1))),
                ),
            )
        val refreshedIds = ConcurrentLinkedQueue<Long>()
        every { refresher.refresh(any()) } answers {
            refreshedIds.add(firstArg<CollectionPlayerSnapshotCandidate>().collectionPlayerId)
            fetched()
        }

        // when
        sut.refresh()

        // then
        awaitBatch()
        assertThat(refreshedIds).containsExactlyInAnyOrder(2, 5, 3, 6, 4)
    }

    @Test
    fun `후보가 모자라면 있는 만큼만 받는다`() {
        // given
        every { candidateReader.read(any()) } returns
            read(listOf(candidate(1, null), candidate(2, now.minus(Duration.ofDays(1))), candidate(3, null)))
        val refreshedIds = ConcurrentLinkedQueue<Long>()
        every { refresher.refresh(any()) } answers {
            refreshedIds.add(firstArg<CollectionPlayerSnapshotCandidate>().collectionPlayerId)
            fetched()
        }

        // when
        sut.refresh()

        // then
        awaitBatch()
        assertThat(refreshedIds).containsExactlyInAnyOrder(1, 2, 3)
    }

    @Test
    fun `후보가 없으면 아무것도 받지 않는다`() {
        // given
        every { candidateReader.read(any()) } returns read(emptyList())

        // when
        sut.refresh()

        // then
        awaitBatch()
        verify(exactly = 0) { refresher.refresh(any()) }
    }

    @Test
    fun `모두 실패해도 다음 틱은 새로 고른다`() {
        // given
        every { candidateReader.read(any()) } returns
            read((1L..5L).map { candidate(it, null) }) andThen
            read((6L..10L).map { candidate(it, null) })
        val refreshedIds = ConcurrentLinkedQueue<Long>()
        every { refresher.refresh(any()) } answers {
            refreshedIds.add(firstArg<CollectionPlayerSnapshotCandidate>().collectionPlayerId)
            CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = false)
        }
        sut.refresh()
        awaitBatch()

        // when
        sut.refresh()

        // then
        awaitBatch()
        verify(exactly = 2) { candidateReader.read(any()) }
        assertThat(refreshedIds).containsExactlyInAnyOrderElementsOf(1L..10L)
        sut.logSummary()
        assertThat(summaryLine()).contains(" failed=10 ")
    }

    @Test
    fun `후보를 읽다 실패해도 다음 틱은 새로 고른다`() {
        // given
        every { candidateReader.read(any()) } throws RuntimeException("db down") andThen read(listOf(candidate(1, null)))
        every { refresher.refresh(any()) } returns fetched()
        sut.refresh()
        awaitBatch()

        // when
        sut.refresh()

        // then
        awaitBatch()
        verify(exactly = 2) { candidateReader.read(any()) }
        verify(exactly = 1) { refresher.refresh(any()) }
    }

    @Test
    fun `새로 받기가 던져도 나머지 후보의 결과를 센다`() {
        // given
        every { candidateReader.read(any()) } returns read(listOf(candidate(1, null), candidate(2, null)))
        every { refresher.refresh(match { it.collectionPlayerId == 1L }) } throws RuntimeException("boom")
        every { refresher.refresh(match { it.collectionPlayerId == 2L }) } returns fetched()

        // when
        sut.refresh()

        // then
        awaitBatch()
        sut.logSummary()
        assertThat(summaryLine()).contains("fetched=1 ", " failed=1 ")
    }

    @Test
    fun `점검 응답을 받으면 그 틱의 남은 후보는 받지 않는다`() {
        // given
        val sut =
            CollectionPlayerSnapshotRefreshService(
                properties = CollectionPlayerSnapshotRefreshScheduleProperties(concurrency = 1),
                candidateReader = candidateReader,
                refresher = refresher,
                maintenanceChecker = maintenanceChecker,
                clock = Clock.fixed(now, ZoneOffset.UTC),
                executor = executor,
            )
        every { candidateReader.read(any()) } returns read((1L..3L).map { candidate(it, null) })
        // 어느 후보가 먼저 허가를 얻는지는 정해져 있지 않으므로, 먼저 불린 것이 점검을 받도록 둔다
        every { refresher.refresh(any()) } returns CollectionPlayerSnapshotRefreshResult.UnderMaintenance

        // when
        sut.refresh()

        // then
        awaitBatch()
        verify(exactly = 1) { refresher.refresh(any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains(" underMaintenance=1 ", " failed=0 ")
    }

    @Test
    fun `점검 응답 전에 시작한 새로 받기는 끝까지 센다`() {
        // given
        every { candidateReader.read(any()) } returns read((1L..2L).map { candidate(it, null) })
        val calls = AtomicInteger(0)
        val inFlightEntered = CountDownLatch(1)
        val maintenanceAnswered = CountDownLatch(1)
        every { refresher.refresh(any()) } answers {
            if (calls.incrementAndGet() == 1) {
                inFlightEntered.countDown()
                maintenanceAnswered.await(5, TimeUnit.SECONDS)
                fetched()
            } else {
                inFlightEntered.await(5, TimeUnit.SECONDS)
                maintenanceAnswered.countDown()
                CollectionPlayerSnapshotRefreshResult.UnderMaintenance
            }
        }

        // when
        sut.refresh()

        // then
        awaitBatch()
        verify(exactly = 2) { refresher.refresh(any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains("fetched=1 ", " underMaintenance=1 ")
    }

    @Test
    fun `함께 도는 새로 받기가 concurrency 를 넘지 않는다`() {
        // given
        every { candidateReader.read(any()) } returns read((1L..5L).map { candidate(it, null) })
        val inside = AtomicInteger(0)
        val maxInside = AtomicInteger(0)
        val twoEntered = CountDownLatch(2)
        val threeEntered = CountDownLatch(3)
        every { refresher.refresh(any()) } answers {
            maxInside.accumulateAndGet(inside.incrementAndGet(), ::maxOf)
            twoEntered.countDown()
            threeEntered.countDown()
            try {
                gate.await(10, TimeUnit.SECONDS)
                fetched()
            } finally {
                inside.decrementAndGet()
            }
        }

        // when
        sut.refresh()

        // then
        assertThat(twoEntered.await(5, TimeUnit.SECONDS)).isTrue()
        assertThat(threeEntered.await(300, TimeUnit.MILLISECONDS)).isFalse()
        gate.countDown()
        awaitBatch()
        assertThat(maxInside.get()).isEqualTo(2)
        verify(exactly = 5) { refresher.refresh(any()) }
    }

    @Test
    fun `요약 로그에 결과별 수와 아직 받지 않은 몫이 든다`() {
        // given
        every { candidateReader.read(any()) } returns
            read(
                listOf(
                    candidate(1, null),
                    candidate(2, null),
                    candidate(3, now.minus(Duration.ofDays(1))),
                    candidate(4, now.minus(Duration.ofDays(30))),
                    candidate(5, now.minus(Duration.ofDays(30))),
                ),
                idCount = 6,
            )
        every { refresher.refresh(any()) } answers {
            when (firstArg<CollectionPlayerSnapshotCandidate>().collectionPlayerId) {
                1L -> fetched()
                2L -> CollectionPlayerSnapshotRefreshResult.Fetched(updated(now.minus(Duration.ofDays(1))))
                3L -> CollectionPlayerSnapshotRefreshResult.NotFound(updated(now.minus(Duration.ofDays(30))))
                4L -> CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = true)
                else -> CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = false)
            }
        }
        sut.refresh()
        awaitBatch()

        // when
        sut.logSummary()

        // then
        assertThat(summaryLine()).isEqualTo(
            "[플레이어 스냅샷 수집] 요약 fetched=2 notFound=1 underMaintenance=0 failed=1 writeFailed=1 " +
                "inserted=1 updated=2 rewrittenWithin7Days=1 candidateIds=6 candidates=5 unfetchedCandidates=2 " +
                "unfetchedShare=0.40 skippedTicks=0 maintenanceTicks=0",
        )
    }

    @Test
    fun `후보가 없던 요약은 아직 받지 않은 몫을 - 로 적는다`() {
        // given
        every { maintenanceChecker.isUnderMaintenance() } returns true
        sut.refresh()
        awaitBatch()

        // when
        sut.logSummary()

        // then
        assertThat(summaryLine()).contains(" candidateIds=0 candidates=0 unfetchedCandidates=0 unfetchedShare=- ")
    }

    @Test
    fun `셀 것이 없으면 요약을 남기지 않는다`() {
        // given
        every { maintenanceChecker.isUnderMaintenance() } returns true
        sut.refresh()
        awaitBatch()
        sut.logSummary()
        logAppender.list.clear()

        // when
        sut.logSummary()

        // then
        assertThat(logAppender.list).isEmpty()
    }

    private fun awaitBatch() {
        assertThat(batchDone.tryAcquire(5, TimeUnit.SECONDS)).describedAs("넘긴 일이 끝나야 한다").isTrue()
    }

    private fun summaryLine(): String =
        logAppender.list
            .map { it.formattedMessage }
            .single { it.startsWith("[플레이어 스냅샷 수집] 요약") }

    private fun read(
        candidates: List<CollectionPlayerSnapshotCandidate>,
        idCount: Int = 51,
    ) = CollectionPlayerSnapshotCandidateRead(idCount = idCount, candidates = candidates)

    private fun candidate(
        id: Long,
        receivedAt: Instant?,
    ) = CollectionPlayerSnapshotCandidate(
        collectionPlayerId = id,
        brawlStarsTag = "#P$id",
        receivedAt = receivedAt,
    )

    private fun fetched() =
        CollectionPlayerSnapshotRefreshResult.Fetched(
            CollectionPlayerSnapshotWrite(inserted = true, previousReceivedAt = null),
        )

    private fun updated(previousReceivedAt: Instant) =
        CollectionPlayerSnapshotWrite(inserted = false, previousReceivedAt = previousReceivedAt)
}
