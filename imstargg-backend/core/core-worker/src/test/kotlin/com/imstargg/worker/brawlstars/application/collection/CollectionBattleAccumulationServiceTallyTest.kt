package com.imstargg.worker.brawlstars.application.collection

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import com.imstargg.worker.brawlstars.domain.collection.CollectionBattleAccumulationTallySnapshot
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailureClassifier
import com.imstargg.worker.brawlstars.implement.collection.BattleLogReader
import com.imstargg.worker.brawlstars.implement.collection.CollectionBattleAggregator
import com.imstargg.worker.brawlstars.implement.collection.CollectionBattleScheduleProperties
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
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import org.springframework.dao.QueryTimeoutException
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.test.util.ReflectionTestUtils
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException
import org.springframework.web.client.ResourceAccessException
import java.net.SocketTimeoutException

/**
 * 통계 수집의 뽑기 조건과 요약의 셈을 고정한다. 컨텍스트 없이 뽑기 · 호출 · 저장을 모두 mockk 로 쥔다.
 * 분류기는 예외를 뜻으로 바꾸기만 하므로 실제 것을 쓴다(점검 등록만 mockk).
 */
class CollectionBattleAccumulationServiceTallyTest {
    private val properties = CollectionBattleScheduleProperties(playerCount = 5, concurrency = 3)
    private val targetReader = mockk<CollectionPlayerTargetReader>()
    private val battleLogReader = mockk<BattleLogReader>()
    private val aggregator = mockk<CollectionBattleAggregator>()
    private val statusUpdater = mockk<CollectionPlayerStatusUpdater>(relaxUnitFun = true)
    private val maintenanceChecker = mockk<BrawlStarsApiMaintenanceChecker>()
    private val maintenanceAutoRegistrar = mockk<BrawlStarsApiMaintenanceAutoRegistrar>(relaxUnitFun = true)

    private val sut =
        CollectionBattleAccumulationService(
            properties = properties,
            targetReader = targetReader,
            battleLogReader = battleLogReader,
            collectionBattleAggregator = aggregator,
            collectionPlayerStatusUpdater = statusUpdater,
            brawlStarsApiMaintenanceChecker = maintenanceChecker,
            brawlStarsApiFailureClassifier = BrawlStarsApiFailureClassifier(maintenanceAutoRegistrar),
        )

    // 서비스 로거는 테스트 JVM 전체가 함께 쓰므로 테스트마다 붙이고 떼어 낸다
    private val serviceLogger = LoggerFactory.getLogger(CollectionBattleAccumulationService::class.java) as Logger
    private val logAppender = ListAppender<ILoggingEvent>()
    private var previousLevel: Level? = null

    @BeforeEach
    fun setUp() {
        previousLevel = serviceLogger.level
        serviceLogger.level = Level.INFO
        logAppender.start()
        serviceLogger.addAppender(logAppender)
        every { maintenanceChecker.isUnderMaintenance() } returns false
        every { battleLogReader.read(any(), any()) } returns emptyList()
        every { aggregator.aggregate(any()) } returns 0
    }

    @AfterEach
    fun tearDown() {
        serviceLogger.detachAppender(logAppender)
        serviceLogger.level = previousLevel
    }

    @Test
    fun `표시되고 ACTIVE 인 것만 대상이라는 조건으로 뽑는다`() {
        // given
        val isTarget = slot<(CollectionPlayerEntity) -> Boolean>()
        every { targetReader.read(any(), any(), capture(isTarget)) } returns targets(players(1L..5L), readCount = 1)

        // when
        sut.accumulate()

        // then
        verify(exactly = 1) { targetReader.read(properties.playerCount, any(), any()) }
        val condition = isTarget.captured
        assertThat(condition(entity(statsTarget = true, status = CollectionPlayerStatus.ACTIVE))).isTrue()
        assertThat(condition(entity(statsTarget = false, status = CollectionPlayerStatus.ACTIVE))).isFalse()
        assertThat(condition(entity(statsTarget = true, status = CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE))).isFalse()
        assertThat(condition(entity(statsTarget = false, status = CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE))).isFalse()
    }

    @Test
    fun `받은 플레이어가 모자라면 받은 만큼만 부르고 모자란 틱으로 센다`() {
        // given
        every { targetReader.read(any(), any(), any()) } returns targets(players(1L..2L), readCount = 3)

        // when
        sut.accumulate()

        // then
        verify(exactly = 1) { battleLogReader.read("#P1", any()) }
        verify(exactly = 1) { battleLogReader.read("#P2", any()) }
        verify(exactly = 2) { battleLogReader.read(any(), any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains(
            "ticks=1 ",
            " firstReadShortageTicks=1 ",
            " shortageTicks=1 ",
            " requests=2 ",
        )
    }

    @Test
    fun `받은 플레이어가 없으면 호출 없이 예외 없이 끝난다`() {
        // given - 풀이 빈 틱과 조건에 맞는 줄이 없는 틱
        every { targetReader.read(any(), any(), any()) } returnsMany
            listOf(
                CollectionPlayerTargets(players = emptyList(), idCount = 0, candidateCount = 0, targetCount = 0, readCount = 3),
                CollectionPlayerTargets(players = emptyList(), idCount = 300, candidateCount = 250, targetCount = 0, readCount = 3),
            )

        // when
        sut.accumulate()
        sut.accumulate()

        // then
        verify(exactly = 0) { battleLogReader.read(any(), any()) }
        verify(exactly = 0) { aggregator.aggregate(any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains(
            "ticks=2 ",
            " shortageTicks=2 ",
            " requests=0 ",
            " candidateIds=300 ",
            " targetPlayers=0 ",
            " targetRate=0.00",
        )
    }

    @Test
    fun `요약에 요청과 결과와 넣은 전투 수가 실린다`() {
        // given - 성공 셋(넣은 전투 7) · 404 하나 · 429 하나
        every { targetReader.read(any(), any(), any()) } returns targets(players(1L..5L), readCount = 1)
        every { battleLogReader.read("#P4", any()) } throws clientError(HttpStatus.NOT_FOUND)
        every { battleLogReader.read("#P5", any()) } throws clientError(HttpStatus.TOO_MANY_REQUESTS)
        every { aggregator.aggregate(any()) } returnsMany listOf(2, 2, 3)

        // when
        sut.accumulate()

        // then
        verify(exactly = 1) { statusUpdater.markBattleLogUnavailable(4L) }
        sut.logSummary()
        assertThat(summaryLine()).contains(
            " requests=5 ",
            " notFound=1 ",
            " tooManyRequests=1 ",
            " underMaintenance=0 ",
            " failed=0 ",
            " insertedBattles=7 ",
        )
    }

    @Test
    fun `점검 응답과 그 밖의 실패를 가른다`() {
        // given - 503 · 403 · 읽기 시간 초과 · 저장 실패(재시도 소진) · 404 표시 실패
        every { targetReader.read(any(), any(), any()) } returns targets(players(1L..5L), readCount = 1)
        every { battleLogReader.read("#P1", any()) } throws
            HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "Service Unavailable", HttpHeaders(), ByteArray(0), null)
        every { battleLogReader.read("#P2", any()) } throws clientError(HttpStatus.FORBIDDEN)
        every { battleLogReader.read("#P3", any()) } throws
            ResourceAccessException("I/O error on GET request: Read timed out", SocketTimeoutException("Read timed out"))
        every { battleLogReader.read("#P5", any()) } throws clientError(HttpStatus.NOT_FOUND)
        every { aggregator.aggregate(any()) } throws QueryTimeoutException("lock timeout")
        every { statusUpdater.markBattleLogUnavailable(5L) } throws QueryTimeoutException("lock timeout")

        // when
        sut.accumulate()

        // then
        sut.logSummary()
        assertThat(summaryLine()).contains(
            " requests=5 ",
            " notFound=0 ",
            " tooManyRequests=0 ",
            " underMaintenance=1 ",
            " failed=4 ",
            " insertedBattles=0 ",
        )
    }

    @Test
    fun `요약에 고른 ID 와 맞은 수와 그 비율이 실린다`() {
        // given
        every { targetReader.read(any(), any(), any()) } returnsMany
            listOf(
                CollectionPlayerTargets(players(1L..5L), idCount = 12, candidateCount = 10, targetCount = 9, readCount = 1),
                CollectionPlayerTargets(players(6L..10L), idCount = 24, candidateCount = 20, targetCount = 8, readCount = 2),
            )
        sut.accumulate()
        sut.accumulate()

        // when
        sut.logSummary()

        // then - 17 / 36 = 0.472…
        assertThat(summaryLine()).isEqualTo(
            "[배틀 통계 축적] 요약" +
                " ticks=2 firstReadShortageTicks=1 shortageTicks=0 maintenanceTicks=0" +
                " requests=10 notFound=0 tooManyRequests=0 underMaintenance=0 failed=0 insertedBattles=0" +
                " candidateIds=36 candidatePlayers=30 targetPlayers=17 targetRate=0.47",
        )
    }

    @Test
    fun `요약 한 줄은 키를 정해진 차례로 싣고 고른 ID 가 없으면 비율을 - 로 둔다`() {
        // given
        val snapshot =
            CollectionBattleAccumulationTallySnapshot(
                ticks = 0,
                firstReadShortageTicks = 0,
                shortageTicks = 0,
                maintenanceTicks = 3,
                requests = 0,
                notFound = 0,
                tooManyRequests = 0,
                underMaintenance = 0,
                failed = 0,
                insertedBattles = 0,
                candidateIds = 0,
                candidatePlayers = 0,
                targetPlayers = 0,
            )

        // when
        val actual = sut.summaryMessage(snapshot)

        // then
        assertThat(actual).isEqualTo(
            "[배틀 통계 축적] 요약" +
                " ticks=0 firstReadShortageTicks=0 shortageTicks=0 maintenanceTicks=3" +
                " requests=0 notFound=0 tooManyRequests=0 underMaintenance=0 failed=0 insertedBattles=0" +
                " candidateIds=0 candidatePlayers=0 targetPlayers=0 targetRate=-",
        )
    }

    @Test
    fun `점검 중인 틱은 호출하지 않고 점검 틱으로 센다`() {
        // given
        every { maintenanceChecker.isUnderMaintenance() } returns true

        // when
        sut.accumulate()

        // then
        verify(exactly = 0) { targetReader.read(any(), any(), any()) }
        verify(exactly = 0) { battleLogReader.read(any(), any()) }
        sut.logSummary()
        assertThat(summaryLine()).contains("ticks=0 ", " maintenanceTicks=1 ", " requests=0 ", " targetRate=-")
    }

    @Test
    fun `모은 것이 없으면 요약을 남기지 않는다`() {
        // given
        every { targetReader.read(any(), any(), any()) } returns targets(players(1L..5L), readCount = 1)
        sut.accumulate()
        sut.logSummary()
        logAppender.list.clear()

        // when
        sut.logSummary()

        // then
        assertThat(summaryLines()).isEmpty()
    }

    private fun summaryLines(): List<String> =
        logAppender.list
            .map { it.formattedMessage }
            .filter { it.startsWith("[배틀 통계 축적] 요약") }

    private fun summaryLine(): String = summaryLines().single()

    private fun targets(
        players: List<CollectionPlayerEntity>,
        readCount: Int,
    ) = CollectionPlayerTargets(
        players = players,
        idCount = players.size * 2,
        candidateCount = players.size * 2,
        targetCount = players.size,
        readCount = readCount,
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

    private fun clientError(status: HttpStatus): HttpClientErrorException =
        HttpClientErrorException.create(status, status.reasonPhrase, HttpHeaders(), ByteArray(0), null)
}
