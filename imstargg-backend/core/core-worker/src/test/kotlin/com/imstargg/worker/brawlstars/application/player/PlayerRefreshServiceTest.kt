package com.imstargg.worker.brawlstars.application.player

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import com.imstargg.CoreWorkerContextTest
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.core.enums.PlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import com.imstargg.worker.brawlstars.implement.PlayerRefreshScheduleProperties
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceAutoRegistrar
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceChecker
import com.imstargg.worker.brawlstars.implement.player.PlayerDeactivator
import com.imstargg.worker.brawlstars.implement.player.PlayerSyncer
import io.mockk.every
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException
import kotlin.random.Random

/**
 * 컨텍스트의 서비스를 쓰는 테스트는 ACTIVE 플레이어를 한 명만 저장한다 — 무작위 ID 가 늘 그 플레이어 ID 이하라 매번 그 플레이어가 뽑힌다.
 * 추출을 보는 테스트는 정해 둔 ID 를 차례로 돌려주는 [Random] 으로 서비스를 직접 만든다.
 */
class PlayerRefreshServiceTest(
    private val sut: PlayerRefreshService,
    private val brawlStarsClient: BrawlStarsClient,
    private val playerRepository: PlayerJpaRepository,
    private val brawlStarsApiMaintenanceRepository: BrawlStarsApiMaintenanceJpaRepository,
    private val playerSyncer: PlayerSyncer,
    private val playerDeactivator: PlayerDeactivator,
    private val brawlStarsApiMaintenanceChecker: BrawlStarsApiMaintenanceChecker,
    private val brawlStarsApiMaintenanceAutoRegistrar: BrawlStarsApiMaintenanceAutoRegistrar,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    // 서비스 로거는 테스트 JVM 전체가 함께 쓰므로 테스트마다 붙이고 떼어 낸다
    private val serviceLogger = LoggerFactory.getLogger(PlayerRefreshService::class.java) as Logger
    private val logAppender = ListAppender<ILoggingEvent>()

    @BeforeEach
    fun setUp() {
        logAppender.start()
        serviceLogger.addAppender(logAppender)
    }

    @AfterEach
    fun tearDown() {
        serviceLogger.detachAppender(logAppender)
        cleanUp.all()
    }

    @Test
    fun `플레이어마다 무작위 ID 를 따로 뽑아 그 ID 이상의 첫 ACTIVE 플레이어를 새로고침한다`() {
        // given
        val ids = (1..5).map { playerRepository.save(aPlayerEntity().withBrawlStarsTag("#RANDOM$it").build()).id!! }
        every { brawlStarsClient.getPlayerInformation(any()) } throws notFound()
        val sut = refreshService(playerCount = 3, drawnIds = listOf(ids[0], ids[3], ids[4]))

        // when
        sut.refresh()

        // then
        assertThat(statusByTag())
            .containsEntry("#RANDOM1", PlayerStatus.DELETED)
            .containsEntry("#RANDOM2", PlayerStatus.ACTIVE)
            .containsEntry("#RANDOM3", PlayerStatus.ACTIVE)
            .containsEntry("#RANDOM4", PlayerStatus.DELETED)
            .containsEntry("#RANDOM5", PlayerStatus.DELETED)
    }

    @Test
    fun `뽑은 ID 가 비활성 플레이어면 다음 ACTIVE 플레이어를 고르고 같은 플레이어는 한 번만 새로고침한다`() {
        // given
        val active1 = playerRepository.save(aPlayerEntity().withBrawlStarsTag("#ACTIVE1").build())
        val deleted = playerRepository.save(aPlayerEntity().withBrawlStarsTag("#DELETED").withStatus(PlayerStatus.DELETED).build())
        val active2 = playerRepository.save(aPlayerEntity().withBrawlStarsTag("#ACTIVE2").build())
        every { brawlStarsClient.getPlayerInformation(any()) } throws notFound()
        val sut = refreshService(playerCount = 3, drawnIds = listOf(deleted.id!!, active2.id!!, deleted.id!!))

        // when
        sut.refresh()

        // then
        verify(exactly = 1) { brawlStarsClient.getPlayerInformation("#ACTIVE2") }
        verify(exactly = 0) { brawlStarsClient.getPlayerInformation(active1.brawlStarsTag) }
        verify(exactly = 0) { brawlStarsClient.getPlayerInformation("#DELETED") }
    }

    @Test
    fun `로그 머리는 갱신과 가르도록 플레이어 새로고침이다`() {
        // given
        val tag = "#REFRESHLOG"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
        every { brawlStarsClient.getPlayerInformation(tag) } throws notFound()

        // when
        sut.refresh()

        // then
        val warn = logAppender.list.single { it.level == Level.WARN }
        assertThat(warn.formattedMessage).isEqualTo("[플레이어 새로고침] 플레이어 삭제됨 tag=$tag")
    }

    @Test
    fun `플레이어 조회가 404 면 플레이어를 DELETED 로 바꾼다`() {
        // given
        val tag = "#REFRESH404"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())

        every { brawlStarsClient.getPlayerInformation(tag) } throws notFound()

        // when
        sut.refresh()

        // then
        assertThat(playerRepository.findByBrawlStarsTag(tag)!!.status).isEqualTo(PlayerStatus.DELETED)
    }

    @Test
    fun `503 이면 점검을 등록한다`() {
        // given
        val tag = "#REFRESH503"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())

        every { brawlStarsClient.getPlayerInformation(tag) } throws serviceUnavailable()

        // when
        sut.refresh()

        // then
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(1)
    }

    private fun refreshService(
        playerCount: Int,
        drawnIds: List<Long>,
    ): PlayerRefreshService =
        PlayerRefreshService(
            properties = PlayerRefreshScheduleProperties(playerCount = playerCount),
            playerRepository = playerRepository,
            playerSyncer = playerSyncer,
            playerDeactivator = playerDeactivator,
            brawlStarsApiMaintenanceChecker = brawlStarsApiMaintenanceChecker,
            brawlStarsApiMaintenanceAutoRegistrar = brawlStarsApiMaintenanceAutoRegistrar,
            random = randomReturning(drawnIds),
        )

    /** `nextLong(from, until)` 마다 [ids] 를 차례로 돌려준다. 다른 호출은 쓰지 않으므로 막는다. */
    private fun randomReturning(ids: List<Long>): Random {
        val iterator = ids.iterator()
        return object : Random() {
            override fun nextBits(bitCount: Int): Int = throw UnsupportedOperationException()

            override fun nextLong(
                from: Long,
                until: Long,
            ): Long = iterator.next().also { require(it in from until until) { "id=$it 가 [$from, $until) 밖이다" } }
        }
    }

    private fun statusByTag(): Map<String, PlayerStatus> = playerRepository.findAll().associate { it.brawlStarsTag to it.status }

    private fun notFound(): HttpClientErrorException =
        HttpClientErrorException.create(HttpStatus.NOT_FOUND, "Not Found", HttpHeaders(), ByteArray(0), null)

    private fun serviceUnavailable(): HttpServerErrorException =
        HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "Service Unavailable", HttpHeaders(), ByteArray(0), null)
}
