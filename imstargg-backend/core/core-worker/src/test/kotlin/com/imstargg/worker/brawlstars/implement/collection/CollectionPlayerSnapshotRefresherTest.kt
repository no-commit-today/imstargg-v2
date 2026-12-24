package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.CoreWorkerContextTest
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.PlayerClubResponse
import com.imstargg.client.brawlstars.response.PlayerIconResponse
import com.imstargg.client.brawlstars.response.PlayerResponse
import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerSnapshotJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotCandidate
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotRefreshResult
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotWrite
import com.imstargg.worker.brawlstars.implement.BrawlStarsApiFailureClassifier
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceAutoRegistrar
import io.github.resilience4j.ratelimiter.RateLimiter
import io.github.resilience4j.ratelimiter.RequestNotPermitted
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.transaction.CannotCreateTransactionException
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException
import org.springframework.web.client.ResourceAccessException
import org.springframework.web.client.RestClientException
import java.net.SocketTimeoutException
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.util.concurrent.atomic.AtomicReference

class CollectionPlayerSnapshotRefresherTest(
    private val sut: CollectionPlayerSnapshotRefresher,
    private val brawlStarsClient: BrawlStarsClient,
    private val failureClassifier: BrawlStarsApiFailureClassifier,
    private val snapshotRepository: CollectionPlayerSnapshotJpaRepository,
    private val collectionPlayerRepository: CollectionPlayerJpaRepository,
    private val playerRepository: PlayerJpaRepository,
    private val brawlStarsApiMaintenanceRepository: BrawlStarsApiMaintenanceJpaRepository,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    private val tag = "#REFRESH1"
    private val candidate = CollectionPlayerSnapshotCandidate(collectionPlayerId = 11L, brawlStarsTag = tag, receivedAt = null)

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `받으면 스냅샷을 쓰고 받음을 돌려준다`() {
        // given
        every { brawlStarsClient.getPlayerInformation(tag) } returns aResponse()

        // when
        val actual = sut.refresh(candidate)

        // then
        assertThat(actual)
            .isEqualTo(
                CollectionPlayerSnapshotRefreshResult.Fetched(
                    CollectionPlayerSnapshotWrite(inserted = true, previousReceivedAt = null),
                ),
            )
        val saved = snapshotRepository.findById(11L).orElseThrow()
        assertThat(saved.result).isEqualTo(CollectionPlayerSnapshotResult.FOUND)
        assertThat(saved.profile!!.name).isEqualTo("리프레셔")
    }

    @Test
    fun `받은 시각은 한 번 잰 시각을 쓴다`() {
        // given
        val fixedAt = Instant.parse("2026-12-11T03:00:00Z")
        val refresher =
            CollectionPlayerSnapshotRefresher(
                brawlStarsClient = brawlStarsClient,
                failureClassifier = failureClassifier,
                writer = realWriter(),
                clock = Clock.fixed(fixedAt, ZoneOffset.UTC),
            )
        every { brawlStarsClient.getPlayerInformation(tag) } returns aResponse()

        // when
        refresher.refresh(candidate)

        // then
        assertThat(snapshotRepository.findById(11L).orElseThrow().receivedAt).isEqualTo(fixedAt)
    }

    @Test
    fun `받은 시각은 응답이 온 뒤에 잰다`() {
        // given
        val beforeCall = Instant.parse("2026-12-11T03:00:00Z")
        val afterCall = beforeCall.plusSeconds(30)
        val now = AtomicReference(beforeCall)
        val refresher = refresherWith(clockReading(now))
        every { brawlStarsClient.getPlayerInformation(tag) } answers {
            now.set(afterCall)
            aResponse()
        }

        // when
        refresher.refresh(candidate)

        // then
        assertThat(snapshotRepository.findById(11L).orElseThrow().receivedAt).isEqualTo(afterCall)
    }

    @Test
    fun `404 의 받은 시각도 응답이 온 뒤에 잰다`() {
        // given
        val beforeCall = Instant.parse("2026-12-11T03:00:00Z")
        val afterCall = beforeCall.plusSeconds(30)
        val now = AtomicReference(beforeCall)
        val refresher = refresherWith(clockReading(now))
        every { brawlStarsClient.getPlayerInformation(tag) } answers {
            now.set(afterCall)
            throw HttpClientErrorException.create(HttpStatus.NOT_FOUND, "Not Found", HttpHeaders(), ByteArray(0), null)
        }

        // when
        refresher.refresh(candidate)

        // then
        assertThat(snapshotRepository.findById(11L).orElseThrow().receivedAt).isEqualTo(afterCall)
    }

    @Test
    fun `404 면 없는 태그로 적는다`() {
        // given
        every { brawlStarsClient.getPlayerInformation(tag) } throws
            HttpClientErrorException.create(HttpStatus.NOT_FOUND, "Not Found", HttpHeaders(), ByteArray(0), null)

        // when
        val actual = sut.refresh(candidate)

        // then
        assertThat(actual)
            .isEqualTo(
                CollectionPlayerSnapshotRefreshResult.NotFound(
                    CollectionPlayerSnapshotWrite(inserted = true, previousReceivedAt = null),
                ),
            )
        assertThat(snapshotRepository.findById(11L).orElseThrow().result).isEqualTo(CollectionPlayerSnapshotResult.NOT_FOUND)
    }

    @Test
    fun `503 이면 점검을 등록하고 쓰지 않는다`() {
        // given
        every { brawlStarsClient.getPlayerInformation(tag) } throws
            HttpServerErrorException.create(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Service Unavailable",
                HttpHeaders(),
                ByteArray(0),
                null,
            )

        // when
        val actual = sut.refresh(candidate)

        // then
        assertThat(actual).isEqualTo(CollectionPlayerSnapshotRefreshResult.UnderMaintenance)
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(1)
        assertThat(snapshotRepository.count()).isZero()
    }

    @Test
    fun `503 에서 점검 등록이 던져도 점검으로 돌려준다`() {
        // given
        val registrar = mockk<BrawlStarsApiMaintenanceAutoRegistrar>()
        every { registrar.register() } throws CannotCreateTransactionException("connection timeout")
        val refresher =
            CollectionPlayerSnapshotRefresher(
                brawlStarsClient = brawlStarsClient,
                failureClassifier = BrawlStarsApiFailureClassifier(registrar),
                writer = realWriter(),
                clock = Clock.fixed(Instant.parse("2026-12-11T03:00:00Z"), ZoneOffset.UTC),
            )
        every { brawlStarsClient.getPlayerInformation(tag) } throws
            HttpServerErrorException.create(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Service Unavailable",
                HttpHeaders(),
                ByteArray(0),
                null,
            )

        // when
        val actual = refresher.refresh(candidate)

        // then
        assertThat(actual).isEqualTo(CollectionPlayerSnapshotRefreshResult.UnderMaintenance)
        assertThat(snapshotRepository.count()).isZero()
    }

    @Test
    fun `통신 실패는 실패로 돌려주고 던지지 않는다`() {
        // given
        every { brawlStarsClient.getPlayerInformation(tag) } throws
            ResourceAccessException("I/O error", SocketTimeoutException("Read timed out"))

        // when
        val actual = sut.refresh(candidate)

        // then
        assertThat(actual).isEqualTo(CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = false))
        assertThat(snapshotRepository.count()).isZero()
    }

    @Test
    fun `응답을 해석하지 못해도 실패로 돌려준다`() {
        // given
        every { brawlStarsClient.getPlayerInformation(tag) } throws RestClientException("parse")

        // when
        val actual = sut.refresh(candidate)

        // then
        assertThat(actual).isEqualTo(CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = false))
        assertThat(snapshotRepository.count()).isZero()
    }

    @Test
    fun `제한기에서 밀려도 실패로 돌려준다`() {
        // given
        every { brawlStarsClient.getPlayerInformation(tag) } throws
            RequestNotPermitted.createRequestNotPermitted(RateLimiter.ofDefaults("brawlstars"))

        // when
        val actual = sut.refresh(candidate)

        // then
        assertThat(actual).isEqualTo(CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = false))
        assertThat(snapshotRepository.count()).isZero()
    }

    @Test
    fun `쓰기가 던지면 쓰기 실패로 돌려주고 던지지 않는다`() {
        // given
        val writer = mockk<CollectionPlayerSnapshotWriter>()
        every { writer.writeFound(collectionPlayerId = any(), response = any(), receivedAt = any()) } throws
            DataIntegrityViolationException("duplicate key")
        val refresher =
            CollectionPlayerSnapshotRefresher(
                brawlStarsClient = brawlStarsClient,
                failureClassifier = failureClassifier,
                writer = writer,
                clock = Clock.fixed(Instant.parse("2026-12-11T03:00:00Z"), ZoneOffset.UTC),
            )
        every { brawlStarsClient.getPlayerInformation(tag) } returns aResponse()

        // when
        val actual = refresher.refresh(candidate)

        // then
        assertThat(actual).isEqualTo(CollectionPlayerSnapshotRefreshResult.Failed(writeFailed = true))
        verify(exactly = 1) { writer.writeFound(collectionPlayerId = any(), response = any(), receivedAt = any()) }
    }

    @Test
    fun `player 와 풀 테이블은 바뀌지 않는다`() {
        // given
        collectionPlayerRepository.save(aCollectionPlayerEntity().withBrawlStarsTag(tag).build())
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
        val poolBefore = pool()
        val playersBefore = players()
        every { brawlStarsClient.getPlayerInformation(tag) } returns aResponse()

        // when
        sut.refresh(candidate)

        // then
        assertThat(pool()).isEqualTo(poolBefore)
        assertThat(players()).isEqualTo(playersBefore)
    }

    private fun pool() =
        collectionPlayerRepository.findAll().sortedBy { it.id }.map {
            listOf(it.id, it.brawlStarsTag, it.statsTarget, it.createdAt, it.updatedAt)
        }

    private fun players() =
        playerRepository.findAll().sortedBy { it.id }.map {
            listOf(it.id, it.brawlStarsTag, it.name, it.trophies, it.expPoints, it.updatedAt)
        }

    private fun realWriter() = CollectionPlayerSnapshotWriter(snapshotRepository)

    private fun refresherWith(clock: Clock) =
        CollectionPlayerSnapshotRefresher(
            brawlStarsClient = brawlStarsClient,
            failureClassifier = failureClassifier,
            writer = realWriter(),
            clock = clock,
        )

    /** [now] 에 정해 둔 시각을 읽는다. 호출 중에 흐르는 시간(제한기 대기, 응답 시간)을 그 값을 바꿔 흉내 낸다. */
    private fun clockReading(now: AtomicReference<Instant>): Clock =
        object : Clock() {
            override fun getZone(): ZoneId = ZoneOffset.UTC

            override fun withZone(zone: ZoneId): Clock = this

            override fun instant(): Instant = now.get()
        }

    private fun aResponse() =
        PlayerResponse(
            tag = tag,
            name = "리프레셔",
            nameColor = "0xff0000ff",
            icon = PlayerIconResponse(id = 28000001L),
            trophies = 1000,
            highestTrophies = 1200,
            expLevel = 50,
            expPoints = 5000,
            isQualifiedFromChampionshipChallenge = false,
            victories3vs3 = 10,
            victoriesSolo = 5,
            victoriesDuo = 3,
            bestRoboRumbleTime = 0,
            bestTimeAsBigBrawler = 0,
            totalPrestigeLevel = 0,
            club = PlayerClubResponse(tag = "#CLUBTEST", name = "Test Club"),
            brawlers = emptyList(),
        )
}
