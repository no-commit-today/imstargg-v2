package com.imstargg.batch.statistics.job.percentile

import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.implement.percentile.PlayerPercentileSummaryLogger
import com.imstargg.batch.statistics.implement.percentile.PlayerPercentileValueSyncer
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.core.enums.PlayerPercentileMetric
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotProfileEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerSnapshotJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileDistributionEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileGenerationEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileCheckpointJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileDistributionJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileGenerationJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileRankedSeasonJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileValueJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aBrawler
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aCollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aProfile
import com.imstargg.support.datetime.KOREA_ZONE
import com.ninjasquad.springmockk.MockkBean
import com.ninjasquad.springmockk.MockkSpyBean
import io.mockk.every
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import org.springframework.batch.core.BatchStatus
import org.springframework.batch.core.job.Job
import org.springframework.batch.core.job.parameters.InvalidJobParametersException
import org.springframework.batch.core.job.parameters.JobParameters
import org.springframework.batch.core.job.parameters.JobParametersBuilder
import org.springframework.batch.core.launch.JobOperator
import org.springframework.batch.core.step.AbstractStep
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.core.env.ConfigurableEnvironment
import org.springframework.core.env.MapPropertySource
import org.springframework.dao.InvalidDataAccessApiUsageException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.orm.ObjectOptimisticLockingFailureException
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.TransactionDefinition
import org.springframework.transaction.support.TransactionTemplate
import java.time.Clock
import java.time.Duration
import java.time.Instant

/**
 * 백분위 잡을 운영과 같은 경로([JobOperator.start])로 실행해, 인자가 잡까지 전달되고 옮기기 → 다시 세기 → 세대 쓰기가 도는지 고정한다.
 *
 * 이 잡에는 incrementer 가 없어 한 JVM 에서 같은 인자로 두 번 시작하면 거부된다. 그래서 실행마다 서로 다른 `run.id` 를 준다.
 */
class PlayerPercentileJobConfigTest(
    private val jobOperator: JobOperator,
    @param:Qualifier("playerPercentileJob") private val sut: Job,
    private val environment: ConfigurableEnvironment,
    private val snapshotRepository: CollectionPlayerSnapshotJpaRepository,
    private val collectionPlayerRepository: CollectionPlayerJpaRepository,
    private val valueRepository: PlayerPercentileValueJpaRepository,
    private val checkpointRepository: PlayerPercentileCheckpointJpaRepository,
    private val generationRepository: PlayerPercentileGenerationJpaRepository,
    private val distributionRepository: PlayerPercentileDistributionJpaRepository,
    private val rankedSeasonRepository: PlayerPercentileRankedSeasonJpaRepository,
    private val transactionManager: PlatformTransactionManager,
    private val entityManager: EntityManager,
    private val jdbcTemplate: JdbcTemplate,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @MockkBean(relaxed = true)
    private lateinit var clock: Clock

    @MockkSpyBean
    private lateinit var transactionRunner: JpaBatchTransactionRunner

    private val baseAt = Instant.parse("2026-12-11T00:00:00Z")

    // 옮기기 · 스텝 · 요약의 로거는 테스트 JVM 전체가 함께 쓰므로 테스트마다 붙이고 떼어 낸다.
    // 실패하는 실행의 error 줄과 스택, 실행마다의 요약 줄이 테스트 출력에 찍히지 않게 그동안 위 로거로 넘기지 않는다
    private val summaryLogger = LoggerFactory.getLogger(PlayerPercentileSummaryLogger::class.java) as Logger
    private val mutedLoggers =
        listOf(
            LoggerFactory.getLogger(PlayerPercentileValueSyncer::class.java) as Logger,
            LoggerFactory.getLogger(AbstractStep::class.java) as Logger,
            summaryLogger,
        )
    private val logAppender = ListAppender<ILoggingEvent>()
    private val previousAdditives = mutableMapOf<Logger, Boolean>()

    @BeforeEach
    fun setUp() {
        // 배치의 시계는 스냅샷보다 하루 뒤다. 잡이 시계를 쓰면 세대의 기준 시각이 어긋난다
        val clockAt = baseAt.plus(Duration.ofDays(1))
        every { clock.instant() } returns clockAt
        every { clock.millis() } returns clockAt.toEpochMilli()
        every { clock.zone } returns KOREA_ZONE
        logAppender.start()
        mutedLoggers.forEach { logger ->
            previousAdditives[logger] = logger.isAdditive
            logger.isAdditive = false
            logger.addAppender(logAppender)
        }
    }

    @AfterEach
    fun tearDown() {
        mutedLoggers.forEach { logger ->
            logger.detachAppender(logAppender)
            logger.isAdditive = previousAdditives.getValue(logger)
        }
        cleanUp.all()
    }

    @Test
    fun `스냅샷을 옮기고 한 세대를 낸다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(10), brawlers = listOf(aBrawler(16000000L), aBrawler(16000001L)))
        saveSnapshot(collectionPlayerId = 3L, receivedAt = at(20))

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(valueRepository.count()).isEqualTo(snapshotRepository.count())
        val generation = generationRepository.findAll().single()
        assertThat(generation.referenceAt).isEqualTo(at(20))
        assertThat(generation.rankedSeasonId).isEqualTo(aProfile().rankedSeasonId)
        // 기록이 하나도 없던 첫 실행이라 처음 보인 때를 모른다
        assertThat(rankedSeasonRepository.findAll().map { listOf(it.rankedSeasonId, it.firstSeenAt) })
            .containsExactly(listOf(aProfile().rankedSeasonId, null))
        assertThat(denominatorsOf(generation)).containsExactlyInAnyOrderEntriesOf(
            mapOf(
                (PlayerPercentileMetric.TROPHY to 0L) to 3L,
                (PlayerPercentileMetric.RANKED to 0L) to 3L,
                (PlayerPercentileMetric.BRAWLER_TROPHY to 16000000L) to 3L,
                (PlayerPercentileMetric.BRAWLER_TROPHY to 16000001L) to 1L,
            ),
        )
    }

    @Test
    fun `실행마다 요약 로그를 남긴다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        val generationId = generationRepository.findAll().single().id
        val recountLines =
            logAppender.list
                .filter { it.loggerName == summaryLogger.name }
                .map { it.formattedMessage }
                .filter { it.startsWith("[playerPercentileJob] 다시 세기 ") }
        assertThat(recountLines).hasSize(1)
        assertThat(recountLines.single().split(" ")).contains("generation=$generationId")
    }

    @Test
    fun `기준 시각은 배치의 시계가 아니라 옮긴 지점이다`() {
        // given
        val clockAt = at(30).plus(Duration.ofDays(1))
        every { clock.instant() } returns clockAt
        every { clock.millis() } returns clockAt.toEpochMilli()
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(30))

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(generationRepository.findAll().single().referenceAt).isEqualTo(at(30))
    }

    @Test
    fun `같은 실행이 옮긴 값을 다시 세기가 본다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(0))
        jobOperator.start(sut, jobParameters())
        receiveAgain(collectionPlayerId = 1L, receivedAt = at(60), profile = aProfile().copy(trophies = 61000))

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        val newest = newestGeneration()
        assertThat(newest.referenceAt).isEqualTo(at(60))
        assertThat(countsOf(newest, PlayerPercentileMetric.TROPHY))
            .isEqualTo(mapOf(aProfile().trophies to 1L, 61000 to 1L))
    }

    /** 다시 세기가 읽기 시작하는 때(기준 시각에서 거슬러 7일)와 카운터가 거르는 창의 경계가 맞물리는지 본다. */
    @Test
    fun `기준 시각에서 꼭 7일 전에 받은 줄은 세지 않고 그 1초 뒤에 받은 줄부터 센다`() {
        // given
        val referenceAt = at(0)
        val sevenDaysBefore = referenceAt.minus(Duration.ofDays(7))
        saveSnapshot(collectionPlayerId = 1L, receivedAt = sevenDaysBefore)
        saveSnapshot(collectionPlayerId = 2L, receivedAt = sevenDaysBefore.plusSeconds(1))
        saveSnapshot(collectionPlayerId = 3L, receivedAt = referenceAt)

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        val newest = newestGeneration()
        assertThat(newest.referenceAt).isEqualTo(referenceAt)
        // 분모는 창 밖에 받은 줄까지 대표하는 풀의 줄 수(3)라, 창에 든 줄은 표본의 계정 수로 본다
        assertThat(trophyDistributionOf(newest).sampleCount).isEqualTo(2L)
    }

    @Test
    fun `등록 시기마다 받은 비율이 달라도 풀의 비율로 낸다`() {
        // given
        // 층은 풀의 ID 로 갈린다. 앞 테스트가 올린 ID 를 되돌리고 넣는다
        jdbcTemplate.execute("TRUNCATE TABLE stats_player RESTART IDENTITY")
        try {
            val olderIds = savePoolPlayers(numbers = 1..100, statsTarget = true)
            restartPoolPlayerIdWith(500_001L)
            val newerIds = savePoolPlayers(numbers = 101..400, statsTarget = false)
            // 층 0 은 모두 받았고 층 1 은 300명 가운데 100명만 받았다
            olderIds.forEach { saveSnapshotOnly(collectionPlayerId = it, profile = aProfile().copy(trophies = 60_000)) }
            newerIds.take(100).forEach { saveSnapshotOnly(collectionPlayerId = it, profile = aProfile().copy(trophies = 10_000)) }

            // when
            val execution = jobOperator.start(sut, jobParameters())

            // then
            assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
            val trophy = trophyDistributionOf(newestGeneration())
            assertThat(trophy.counts).isEqualTo(mapOf(10_000 to 300L, 60_000 to 100L))
            assertThat(trophy.denominator).isEqualTo(400L)
            assertThat(trophy.sampleCount).isEqualTo(200L)
        } finally {
            // H2 는 컨텍스트가 함께 쓰고 CleanUp 은 ID 를 되돌리지 않는다. 두면 뒤의 테스트가 층 0 에 풀이 없어 실패한다
            restartPoolPlayerIdWith(1L)
        }
    }

    @Test
    fun `스냅샷 수집이 멈춰 기준 시각이 같아도 세대는 실행마다 난다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        jobOperator.start(sut, jobParameters())

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(generationRepository.findAll().map { it.referenceAt }).containsExactly(at(0), at(0))
    }

    /** 다시 세기가 시즌 기록 전체를 계획에 넘겨야, 기록이 있는 때 새로 본 시즌의 처음 보인 때가 기준 시각으로 적힌다. */
    @Test
    fun `시즌 기록이 있으면 새로 본 시즌은 기준 시각에 처음 보인 것으로 적는다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(0))
        jobOperator.start(sut, jobParameters())
        val newSeasonId = aProfile().rankedSeasonId!! + 1
        receiveAgain(collectionPlayerId = 1L, receivedAt = at(60), profile = aProfile().copy(rankedSeasonId = newSeasonId))

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(rankedSeasonRepository.findAll().sortedBy { it.rankedSeasonId }.map { listOf(it.rankedSeasonId, it.firstSeenAt) })
            .containsExactly(listOf(aProfile().rankedSeasonId, null), listOf(newSeasonId, at(60)))
        val newest = newestGeneration()
        assertThat(newest.rankedSeasonId).isEqualTo(newSeasonId)
        // 시즌 나이 0 이라 창은 한 시간이다. 처음 보인 때를 모르면 상한(24시간)이 된다
        assertThat(newest.rankedWindowHours).isEqualTo(1)
        // 풀은 2줄이고 한 시간 창의 표본은 1줄이라 가중치가 2 다. 상한(24시간)의 표본 2줄로 가중치를 내면 분모가 1 이 된다
        assertThat(denominatorsOf(newest).getValue(PlayerPercentileMetric.RANKED to 0L)).isEqualTo(2L)
    }

    @Test
    fun `규칙에 걸리는 줄이 바뀌면 옮기지 않고도 결과가 바뀐다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(0))
        jobOperator.start(sut, jobParameters())
        val before = denominatorsOf(newestGeneration()).getValue(PlayerPercentileMetric.TROPHY to 0L)
        // 받은 시각은 그대로 두고 값만 빈 계정으로 튼다. 옮기기는 이 줄을 건너뛴다
        twistValue(collectionPlayerId = 1L) {
            it.copy(
                trophies = 0,
                highestTrophies = 0,
                expLevel = 1,
                brawlerCount = 1,
                victories3vs3 = 0,
                victoriesSolo = 0,
                victoriesDuo = 0,
            )
        }

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(denominatorsOf(newestGeneration()).getValue(PlayerPercentileMetric.TROPHY to 0L)).isEqualTo(before - 1)
    }

    @Test
    fun `옮기기가 실패하면 세대를 내지 않는다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        jobOperator.start(sut, jobParameters())
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(60))
        breakBrawlers(collectionPlayerId = 2L)
        val generationCount = generationRepository.count()

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.FAILED)
        assertThat(execution.allFailureExceptions).anyMatch { it is InvalidDataAccessApiUsageException }
        assertThat(generationRepository.count()).isEqualTo(generationCount)
        assertThat(checkpoint().syncedReceivedAt).isEqualTo(at(0))
    }

    @Test
    fun `체크포인트가 그 사이 올라가 있으면 실패하고 세대를 내지 않는다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        // 옮기기의 첫 트랜잭션은 체크포인트 읽기, 둘째가 첫 쪽이다. 첫 쪽을 읽기 전에 다른 실행이 체크포인트를 올리고 커밋한다
        var runCount = 0
        every { transactionRunner.run<Any?>(any()) } answers {
            runCount++
            if (runCount == 2) advanceCheckpointInOtherTransaction(at(120))
            callOriginal()
        }

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.FAILED)
        assertThat(execution.allFailureExceptions).anyMatch { it is ObjectOptimisticLockingFailureException }
        assertThat(generationRepository.count()).isZero()
        assertThat(checkpoint().syncedReceivedAt).isEqualTo(at(120))
    }

    @Test
    fun `풀에 없는 스냅샷이 있으면 실패하고 세대를 내지 않는다`() {
        // given
        snapshotRepository.save(aCollectionPlayerSnapshotEntity().withCollectionPlayerId(1L).withReceivedAt(at(0)).build())

        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.FAILED)
        assertThat(execution.allFailureExceptions).anyMatch { it is IllegalStateException && it.message.orEmpty().contains("표본이 풀보다 많은 층") }
        assertThat(generationRepository.count()).isZero()
    }

    @Test
    fun `스냅샷이 한 줄도 없으면 세대 없이 끝난다`() {
        // when
        val execution = jobOperator.start(sut, jobParameters())

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(generationRepository.count()).isZero()
        assertThat(checkpoint().syncedReceivedAt).isNull()
    }

    @Test
    fun `되돌려 덮어쓰는 인자를 받는다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(60))
        jobOperator.start(sut, jobParameters())
        // 지점(at(60))에서 여유(10분)보다 앞선 줄을 튼다. syncFrom 이 버려지면 평소처럼 at(50) 부터 읽어 이 줄을 되돌리지 못한다
        twistValue(collectionPlayerId = 1L) { it.copy(trophies = 1) }

        // when
        val execution = jobOperator.start(sut, jobParameters(syncFrom = "1970-01-01T00:00:00Z", overwrite = "true"))

        // then
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(valueRepository.findById(1L).get().trophies).isEqualTo(aProfile().trophies)
        assertThat(countsOf(newestGeneration(), PlayerPercentileMetric.TROPHY)).isEqualTo(mapOf(aProfile().trophies to 2L))
    }

    @Test
    fun `지점보다 늦은 되돌림 시작은 거부한다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        jobOperator.start(sut, jobParameters())
        val before = checkpointState()

        // when, then
        assertThatThrownBy { jobOperator.start(sut, jobParameters(syncFrom = at(0).plusSeconds(1).toString())) }
            .isInstanceOf(InvalidJobParametersException::class.java)
            .hasMessageContaining("syncFrom")
        assertThat(checkpointState()).isEqualTo(before)
        assertThat(generationRepository.count()).isEqualTo(1)
    }

    @Test
    fun `지점이 없으면 처음보다 늦은 되돌림 시작은 거부하고 처음은 받는다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))

        // when, then
        assertThatThrownBy { jobOperator.start(sut, jobParameters(syncFrom = "1970-01-01T00:00:01Z")) }
            .isInstanceOf(InvalidJobParametersException::class.java)
        assertThat(checkpointRepository.count()).isZero()
        val execution = jobOperator.start(sut, jobParameters(syncFrom = "1970-01-01T00:00:00Z"))
        assertThat(execution.status).isEqualTo(BatchStatus.COMPLETED)
        assertThat(generationRepository.count()).isEqualTo(1)
    }

    @Test
    fun `인자의 형식이 틀리면 거부한다`() {
        // when, then
        assertThatThrownBy { jobOperator.start(sut, jobParameters(syncFrom = "2026-12-11")) }
            .isInstanceOf(InvalidJobParametersException::class.java)
            .hasMessageContaining("syncFrom")
        assertThatThrownBy { jobOperator.start(sut, jobParameters(overwrite = "yes")) }
            .isInstanceOf(InvalidJobParametersException::class.java)
            .hasMessageContaining("overwrite")
        assertThat(checkpointRepository.count()).isZero()
    }

    @Test
    fun `잡에 incrementer 가 없다`() {
        // when, then
        assertThat(sut.jobParametersIncrementer).isNull()
    }

    @Test
    fun `모르는 인자는 거부한다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        val misspelled =
            JobParametersBuilder()
                .addLong("run.id", System.nanoTime())
                .addString("syncform", "1970-01-01T00:00:00Z")
                .toJobParameters()

        // when, then
        assertThatThrownBy { jobOperator.start(sut, misspelled) }
            .isInstanceOf(InvalidJobParametersException::class.java)
            .hasMessageContaining("syncform")
        assertThat(checkpointRepository.count()).isZero()
        assertThat(generationRepository.count()).isZero()
    }

    /**
     * `--overwrite=true` 는 잡 인자가 아니라 애플리케이션 속성이 된다(Boot 의 잡 러너는 옵션이 아닌 인자만 잡 인자로 쓴다).
     * 새 컨텍스트를 띄우지 않고, 그 속성을 주입받은 환경에 더해 흉내 낸다.
     */
    @Test
    fun `잡 인자를 옵션(--)으로 주면 실패한다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        jobOperator.start(sut, jobParameters())
        val before = checkpointState()
        val optionArgs = MapPropertySource("testOptionArgs", mapOf("overwrite" to "true"))
        environment.propertySources.addFirst(optionArgs)
        try {
            // when
            val execution = jobOperator.start(sut, jobParameters())

            // then
            assertThat(execution.status).isEqualTo(BatchStatus.FAILED)
            assertThat(execution.allFailureExceptions)
                .anyMatch { it is IllegalArgumentException && it.message.orEmpty().contains("overwrite") }
            assertThat(generationRepository.count()).isEqualTo(1)
            assertThat(checkpointState()).isEqualTo(before)
        } finally {
            environment.propertySources.remove(optionArgs.name)
        }
    }

    @Test
    fun `풀 테이블과 스냅샷 테이블이 바뀌지 않는다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(60))
        savePoolPlayer(collectionPlayerId = 3L)
        snapshotRepository.save(CollectionPlayerSnapshotEntity.notFound(collectionPlayerId = 3L, receivedAt = at(30)))
        val snapshotsBefore = snapshotStates()
        val poolBefore = poolStates()

        // when
        jobOperator.start(sut, jobParameters())
        jobOperator.start(sut, jobParameters(syncFrom = "1970-01-01T00:00:00Z", overwrite = "true"))

        // then
        assertThat(generationRepository.count()).isEqualTo(2)
        assertThat(snapshotStates()).isEqualTo(snapshotsBefore)
        assertThat(poolStates()).isEqualTo(poolBefore)
    }

    private fun at(minutes: Long): Instant = baseAt.plus(Duration.ofMinutes(minutes))

    private fun jobParameters(
        syncFrom: String? = null,
        overwrite: String? = null,
    ): JobParameters =
        JobParametersBuilder()
            .addLong("run.id", System.nanoTime())
            .apply { syncFrom?.let { addString("syncFrom", it) } }
            .apply { overwrite?.let { addString("overwrite", it) } }
            .toJobParameters()

    /** 스냅샷과 그 계정의 풀 줄을 하나씩 넣는다. */
    private fun saveSnapshot(
        collectionPlayerId: Long,
        receivedAt: Instant,
        profile: CollectionPlayerSnapshotProfileEmbeddable = aProfile(),
        brawlers: List<CollectionPlayerSnapshotBrawler> = listOf(aBrawler()),
    ) {
        savePoolPlayer(collectionPlayerId)
        saveSnapshotOnly(
            collectionPlayerId = collectionPlayerId,
            receivedAt = receivedAt,
            profile = profile,
            brawlers = brawlers,
        )
    }

    /** 스냅샷만 넣는다. 풀 줄은 [collectionPlayerId] 의 ID 로 이미 있어야 한다. */
    private fun saveSnapshotOnly(
        collectionPlayerId: Long,
        receivedAt: Instant = baseAt,
        profile: CollectionPlayerSnapshotProfileEmbeddable = aProfile(),
        brawlers: List<CollectionPlayerSnapshotBrawler> = listOf(aBrawler()),
    ) {
        snapshotRepository.save(
            aCollectionPlayerSnapshotEntity()
                .withCollectionPlayerId(collectionPlayerId)
                .withReceivedAt(receivedAt)
                .withProfile(profile)
                .withBrawlers(brawlers)
                .build(),
        )
    }

    /** 풀의 ID 는 매겨지는 대로 둔다. [collectionPlayerId] 와 달라도 층은 0 으로 같다. */
    private fun savePoolPlayer(collectionPlayerId: Long) {
        collectionPlayerRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#P$collectionPlayerId").build())
    }

    /** 태그가 `#P<번호>` 인 풀 줄을 번호마다 하나씩 넣고 매겨진 ID 를 돌려준다. */
    private fun savePoolPlayers(
        numbers: IntRange,
        statsTarget: Boolean,
    ): List<Long> =
        collectionPlayerRepository
            .saveAll(numbers.map { aCollectionPlayerEntity().withBrawlStarsTag("#P$it").withStatsTarget(statsTarget).build() })
            .map { it.id!! }

    private fun restartPoolPlayerIdWith(id: Long) {
        jdbcTemplate.execute("alter table stats_player alter column stats_player_id restart with $id")
    }

    private fun receiveAgain(
        collectionPlayerId: Long,
        receivedAt: Instant,
        profile: CollectionPlayerSnapshotProfileEmbeddable,
    ) {
        val snapshot = snapshotRepository.findById(collectionPlayerId).get()
        snapshot.updateFound(
            profile = profile,
            brawlers = snapshot.brawlers!!,
            receivedAt = receivedAt,
        )
        snapshotRepository.save(snapshot)
    }

    /** 브롤러 묶음을 배열이 아닌 값으로 바꾼다. 앱 코드로는 이런 줄을 만들 수 없어 SQL 로 쓴다. */
    private fun breakBrawlers(collectionPlayerId: Long) {
        jdbcTemplate.update(
            "update collection_player_snapshot set brawlers = ? where collection_player_id = ?",
            """{"broken": true}""",
            collectionPlayerId,
        )
    }

    /** 값 줄의 받은 시각은 그대로 두고 값만 바꾼다. */
    private fun twistValue(
        collectionPlayerId: Long,
        twist: (PlayerPercentileValueRow) -> PlayerPercentileValueRow,
    ) {
        val row =
            valueRepository
                .findAllRowsAfter(receivedAt = Instant.EPOCH, collectionPlayerId = 0L, limit = 100L)
                .single { it.collectionPlayerId == collectionPlayerId }
        inOtherTransaction {
            entityManager.find(PlayerPercentileValueEntity::class.java, collectionPlayerId).update(twist(row))
        }
    }

    /** 다른 실행이 체크포인트를 올린 것처럼, 잡의 트랜잭션과 따로 커밋한다. 엿보는 [transactionRunner] 를 거치지 않는다. */
    private fun advanceCheckpointInOtherTransaction(syncedReceivedAt: Instant) {
        inOtherTransaction {
            entityManager
                .find(PlayerPercentileCheckpointEntity::class.java, PlayerPercentileCheckpointEntity.SINGLETON_ID)
                .advance(syncedReceivedAt)
        }
    }

    private fun inOtherTransaction(action: () -> Unit) {
        TransactionTemplate(transactionManager)
            .apply { propagationBehavior = TransactionDefinition.PROPAGATION_REQUIRES_NEW }
            .executeWithoutResult { action() }
    }

    private fun checkpoint(): PlayerPercentileCheckpointEntity =
        checkpointRepository.findById(PlayerPercentileCheckpointEntity.SINGLETON_ID).get()

    private fun checkpointState(): List<Any?> = checkpoint().let { listOf(it.syncedReceivedAt, it.runCount, it.version) }

    private fun newestGeneration(): PlayerPercentileGenerationEntity = generationRepository.findTopByOrderByReferenceAtDescIdDesc()!!

    /** (지표, 브롤러) → 분모. */
    private fun denominatorsOf(generation: PlayerPercentileGenerationEntity): Map<Pair<PlayerPercentileMetric, Long>, Long> =
        distributionRepository
            .findAllByGenerationId(generation.id!!)
            .associate { (it.metric to it.brawlerBrawlStarsId) to it.denominator }

    private fun countsOf(
        generation: PlayerPercentileGenerationEntity,
        metric: PlayerPercentileMetric,
    ): Map<Int, Long> =
        distributionRepository
            .findAllByGenerationId(generation.id!!)
            .single { it.metric == metric && it.brawlerBrawlStarsId == 0L }
            .counts

    private fun trophyDistributionOf(generation: PlayerPercentileGenerationEntity): PlayerPercentileDistributionEntity =
        distributionRepository
            .findAllByGenerationId(generation.id!!)
            .single { it.metric == PlayerPercentileMetric.TROPHY }

    private fun snapshotStates(): List<List<Any?>> =
        snapshotRepository.findAll().sortedBy { it.collectionPlayerId }.map {
            listOf(it.collectionPlayerId, it.receivedAt, it.result, it.profile, it.brawlers, it.createdAt, it.updatedAt)
        }

    private fun poolStates(): List<List<Any?>> =
        collectionPlayerRepository.findAll().sortedBy { it.id }.map {
            listOf(it.id, it.brawlStarsTag, it.statsTarget, it.createdAt, it.updatedAt)
        }
}
