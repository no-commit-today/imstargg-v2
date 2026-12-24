package com.imstargg.worker.renewal.application.player

import com.imstargg.CoreWorkerContextTest
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.BattleResponse
import com.imstargg.client.brawlstars.response.BattleResultBrawlerResponse
import com.imstargg.client.brawlstars.response.BattleResultPlayerResponse
import com.imstargg.client.brawlstars.response.BattleResultResponse
import com.imstargg.client.brawlstars.response.BrawlerStatResponse
import com.imstargg.client.brawlstars.response.EventResponse
import com.imstargg.client.brawlstars.response.ListResponse
import com.imstargg.client.brawlstars.response.PlayerClubResponse
import com.imstargg.client.brawlstars.response.PlayerIconResponse
import com.imstargg.client.brawlstars.response.PlayerResponse
import com.imstargg.core.enums.PlayerStatus
import com.imstargg.core.enums.RenewalStatus
import com.imstargg.core.enums.RenewalType
import com.imstargg.infrastructure.db.core.brawlstars.battle.repository.BattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.system.BrawlStarsApiMaintenanceEntity
import com.imstargg.infrastructure.db.core.brawlstars.system.repository.BrawlStarsApiMaintenanceJpaRepository
import com.imstargg.infrastructure.db.core.renewal.repository.RenewalJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.RenewalEntityFixture.Companion.aRenewalEntity
import com.imstargg.infrastructure.redis.core.statistics.player.PlayerBrawlerStatsCacheStore
import com.imstargg.worker.brawlstars.implement.collection.CollectionBattleAggregator
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import io.mockk.justRun
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException
import java.time.Clock
import java.time.Duration
import java.time.OffsetDateTime
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference

class PlayerRenewalServiceTest(
    private val sut: PlayerRenewalService,
    private val brawlStarsClient: BrawlStarsClient,
    private val renewalRepository: RenewalJpaRepository,
    private val playerRepository: PlayerJpaRepository,
    private val battleRepository: BattleJpaRepository,
    private val collectionPlayerRepository: CollectionPlayerJpaRepository,
    private val brawlStarsApiMaintenanceRepository: BrawlStarsApiMaintenanceJpaRepository,
    private val jdbcTemplate: JdbcTemplate,
    private val clock: Clock,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    @MockkBean
    private lateinit var collectionBattleAggregator: CollectionBattleAggregator

    @MockkBean(relaxed = true)
    private lateinit var playerBrawlerStatsCacheStore: PlayerBrawlerStatsCacheStore

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `통계 집계 태스크 제출이 실패해도 renewal 은 COMPLETED 를 유지한다`() {
        // given
        val tag = "#RENEW1"
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
        every { brawlStarsClient.getPlayerRecentBattles(tag) } returns
            ListResponse(items = emptyList(), paging = null)
        every { collectionBattleAggregator.asyncAggregate(any()) } throws IllegalStateException("제출 실패")

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.COMPLETED)
        verify(exactly = 1) { collectionBattleAggregator.asyncAggregate(emptyList()) }
    }

    @Test
    fun `새 전투가 있으면 전투가 커밋된 뒤 그 플레이어의 통계 캐시를 지우고 수집을 맡긴다`() {
        // given
        val tag = "#RENEWEVICT"
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
        every { brawlStarsClient.getPlayerRecentBattles(tag) } returns
            ListResponse(items = listOf(createBattleResponse(tag)), paging = null)
        justRun { collectionBattleAggregator.asyncAggregate(any()) }
        // 다른 연결에서 세어 커밋된 전투만 보이게 한다
        val battlesCommittedAtEvict = AtomicLong(-1)
        every { playerBrawlerStatsCacheStore.evict(tag) } answers {
            battlesCommittedAtEvict.set(
                Executors.newSingleThreadExecutor().use { it.submit(Callable { battleRepository.count() }).get() },
            )
        }

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.COMPLETED)
        verify(exactly = 1) { playerBrawlerStatsCacheStore.evict(tag) }
        assertThat(battlesCommittedAtEvict.get()).isEqualTo(1)
        verify(exactly = 1) { collectionBattleAggregator.asyncAggregate(match { it.size == 1 }) }
    }

    @Test
    fun `통계 캐시는 완료 전이보다 먼저 응답 태그로 지운다`() {
        // given - 요청 태그와 공식 API 응답 태그가 다르다
        val requestTag = "#RENEWORDERREQ"
        val responseTag = "#RENEWORDERRES"
        savePendingRenewal(requestTag)

        every { brawlStarsClient.getPlayerInformation(requestTag) } returns createPlayerResponse(responseTag)
        every { brawlStarsClient.getPlayerRecentBattles(requestTag) } returns
            ListResponse(items = listOf(createBattleResponse(responseTag)), paging = null)
        justRun { collectionBattleAggregator.asyncAggregate(any()) }
        // 프런트는 갱신이 끝나는 즉시 다시 조회하므로, 캐시를 지우는 순간 갱신은 아직 EXECUTING 이어야 한다
        val statusAtEvict = AtomicReference<RenewalStatus?>(null)
        every { playerBrawlerStatsCacheStore.evict(any()) } answers {
            statusAtEvict.set(
                Executors.newSingleThreadExecutor().use {
                    it
                        .submit(
                            Callable { renewalRepository.findByBrawlStarsTagAndType(requestTag, RenewalType.PLAYER)!!.status },
                        ).get()
                },
            )
        }

        // when
        sut.renew(requestTag)

        // then
        assertThat(statusAtEvict.get()).isEqualTo(RenewalStatus.EXECUTING)
        val saved = renewalRepository.findByBrawlStarsTagAndType(requestTag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.COMPLETED)
        verify(exactly = 1) { playerBrawlerStatsCacheStore.evict(responseTag) }
        verify(exactly = 0) { playerBrawlerStatsCacheStore.evict(requestTag) }
    }

    @Test
    fun `새 전투가 없으면 통계 캐시를 지우지 않는다`() {
        // given
        val tag = "#RENEWNOEVICT"
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
        every { brawlStarsClient.getPlayerRecentBattles(tag) } returns
            ListResponse(items = emptyList(), paging = null)
        justRun { collectionBattleAggregator.asyncAggregate(any()) }

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.COMPLETED)
        verify(exactly = 0) { playerBrawlerStatsCacheStore.evict(any()) }
    }

    @Test
    fun `통계 캐시 삭제가 실패해도 COMPLETED 로 끝내고 수집을 맡긴다`() {
        // given
        val tag = "#RENEWEVICTFAIL"
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
        every { brawlStarsClient.getPlayerRecentBattles(tag) } returns
            ListResponse(items = listOf(createBattleResponse(tag)), paging = null)
        every { playerBrawlerStatsCacheStore.evict(tag) } throws IllegalStateException("캐시 삭제 실패")
        justRun { collectionBattleAggregator.asyncAggregate(any()) }

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.COMPLETED)
        verify(exactly = 1) { collectionBattleAggregator.asyncAggregate(match { it.size == 1 }) }
    }

    @Test
    fun `완료 전이가 버전 충돌로 실패하면 수집을 맡기지 않는다 - 캐시는 지운다`() {
        // given
        val tag = "#RENEWCONFLICT"
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
        // 실행 중으로 바꾼 뒤 공식 API 를 부르는 사이에 다른 실행이 같은 갱신을 바꾼 것으로 만든다
        every { brawlStarsClient.getPlayerRecentBattles(tag) } answers {
            bumpRenewalVersion(tag)
            ListResponse(items = listOf(createBattleResponse(tag)), paging = null)
        }

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.EXECUTING)
        assertThat(battleRepository.count()).isEqualTo(1)
        verify(exactly = 1) { playerBrawlerStatsCacheStore.evict(tag) }
        verify(exactly = 0) { collectionBattleAggregator.asyncAggregate(any()) }
    }

    @Test
    fun `완료 전이가 버전 충돌이 아닌 DB 오류로 실패하면 FAILED 로 끝내고 수집을 맡기지 않는다`() {
        // given - 완료 커밋만 제약 위반으로 실패시킨다
        val tag = "#RENEWCOMPLETEERR"
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
        every { brawlStarsClient.getPlayerRecentBattles(tag) } returns
            ListResponse(items = emptyList(), paging = null)
        jdbcTemplate.execute("alter table renewal add constraint ck_test_renewal_not_completed check (status <> 'COMPLETED')")

        // when
        try {
            sut.renew(tag)
        } finally {
            jdbcTemplate.execute("alter table renewal drop constraint ck_test_renewal_not_completed")
        }

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.FAILED)
        verify(exactly = 0) { collectionBattleAggregator.asyncAggregate(any()) }
    }

    @Test
    fun `API 점검 중이면 공식 API 를 부르지 않고 FAILED 로 끝낸다`() {
        // given
        val tag = "#RENEWMNT"
        savePendingRenewal(tag)
        val now = clock.instant()
        brawlStarsApiMaintenanceRepository.save(
            BrawlStarsApiMaintenanceEntity(
                startTime = now.minus(Duration.ofHours(1)),
                endTime = now.plus(Duration.ofHours(1)),
            ),
        )

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.FAILED)
        verify(exactly = 0) { brawlStarsClient.getPlayerInformation(any()) }
    }

    @Test
    fun `battlelog 만 404 면 전투 0건으로 갱신을 완료한다`() {
        // given
        val tag = "#RENEWBL404"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
        every { brawlStarsClient.getPlayerRecentBattles(tag) } throws notFound()
        justRun { collectionBattleAggregator.asyncAggregate(any()) }

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.COMPLETED)
        val player = playerRepository.findByBrawlStarsTag(tag)!!
        assertThat(player.status).isEqualTo(PlayerStatus.ACTIVE)
        // 픽스처 값(expPoints 50000·클럽 #CLUB12345)이 /players 응답 값으로 바뀌었다 — 프로필 갱신이 실행됐다
        assertThat(player.expPoints).isEqualTo(5000)
        assertThat(player.club?.brawlStarsTag).isEqualTo("#CLUBTEST")
        assertThat(battleRepository.count()).isEqualTo(0)
    }

    @Test
    fun `battlelog 가 429 면 renewal 을 FAILED 로 끝내고 프로필을 갱신하지 않는다`() {
        // given
        val tag = "#RENEWBL429"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
        every { brawlStarsClient.getPlayerRecentBattles(tag) } throws tooManyRequests()

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.FAILED)
        val player = playerRepository.findByBrawlStarsTag(tag)!!
        assertThat(player.status).isEqualTo(PlayerStatus.ACTIVE)
        // /players 응답 값(expPoints 5000·클럽 #CLUBTEST)이 아니라 픽스처 값 그대로다
        assertThat(player.expPoints).isEqualTo(50000)
        assertThat(player.club?.brawlStarsTag).isEqualTo("#CLUB12345")
    }

    @Test
    fun `DB 에 없는 플레이어도 battlelog 만 404 면 플레이어를 만들고 갱신을 완료한다`() {
        // given
        val tag = "#RENEWNEWBL404"
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
        every { brawlStarsClient.getPlayerRecentBattles(tag) } throws notFound()
        justRun { collectionBattleAggregator.asyncAggregate(any()) }

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.COMPLETED)
        val player = playerRepository.findByBrawlStarsTag(tag)
        assertThat(player).isNotNull
        assertThat(player!!.status).isEqualTo(PlayerStatus.ACTIVE)
        assertThat(battleRepository.count()).isEqualTo(0)
    }

    @Test
    fun `플레이어 조회가 404 면 renewal 을 NOT_FOUND 로 끝내고 플레이어를 DELETED 로 바꾼다`() {
        // given
        val tag = "#RENEW404"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
        collectionPlayerRepository.save(aCollectionPlayerEntity().withBrawlStarsTag(tag).build())
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } throws notFound()

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.NOT_FOUND)
        assertThat(playerRepository.findByBrawlStarsTag(tag)!!.status).isEqualTo(PlayerStatus.DELETED)
        assertThat(collectionPlayerRepository.findAllByBrawlStarsTagIn(listOf(tag))).hasSize(1)
    }

    @Test
    fun `삭제 상태인 플레이어를 다시 받으면 renewal 을 COMPLETED 로 끝내고 플레이어를 ACTIVE 로 되돌린다`() {
        // given
        val tag = "#RENEWBACK"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).withStatus(PlayerStatus.DELETED).build())
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } returns createPlayerResponse(tag)
        every { brawlStarsClient.getPlayerRecentBattles(tag) } returns ListResponse(items = emptyList(), paging = null)
        justRun { collectionBattleAggregator.asyncAggregate(any()) }

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.COMPLETED)
        assertThat(playerRepository.findByBrawlStarsTag(tag)!!.status).isEqualTo(PlayerStatus.ACTIVE)
    }

    @Test
    fun `삭제 상태인 플레이어가 여전히 404 면 renewal 을 NOT_FOUND 로 끝내고 삭제 상태로 둔다`() {
        // given
        val tag = "#RENEWSTILL404"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).withStatus(PlayerStatus.DELETED).build())
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } throws notFound()

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.NOT_FOUND)
        assertThat(playerRepository.findByBrawlStarsTag(tag)!!.status).isEqualTo(PlayerStatus.DELETED)
    }

    @Test
    fun `플레이어 404 뒤 NOT_FOUND 전이가 버전 충돌로 실패해도 플레이어의 삭제 표시는 남는다`() {
        // given - 삭제 표시와 NOT_FOUND 전이는 따로 커밋된다
        val tag = "#RENEW404CONFLICT"
        playerRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } answers {
            bumpRenewalVersion(tag)
            throw notFound()
        }

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.EXECUTING)
        assertThat(playerRepository.findByBrawlStarsTag(tag)!!.status).isEqualTo(PlayerStatus.DELETED)
    }

    @Test
    fun `503 이면 점검을 등록하고 renewal 을 FAILED 로 끝낸다`() {
        // given
        val tag = "#RENEW503"
        savePendingRenewal(tag)

        every { brawlStarsClient.getPlayerInformation(tag) } throws serviceUnavailable()

        // when
        sut.renew(tag)

        // then
        val saved = renewalRepository.findByBrawlStarsTagAndType(tag, RenewalType.PLAYER)!!
        assertThat(saved.status).isEqualTo(RenewalStatus.FAILED)
        assertThat(brawlStarsApiMaintenanceRepository.count()).isEqualTo(1)
    }

    private fun savePendingRenewal(tag: String) {
        val renewal = aRenewalEntity().withBrawlStarsTag(tag).build()
        renewal.toPending()
        renewalRepository.save(renewal)
    }

    private fun bumpRenewalVersion(tag: String) {
        jdbcTemplate.update("update renewal set version = version + 1 where brawlstars_tag = ?", tag)
    }

    private fun notFound(): HttpClientErrorException =
        HttpClientErrorException.create(HttpStatus.NOT_FOUND, "Not Found", HttpHeaders(), ByteArray(0), null)

    private fun tooManyRequests(): HttpClientErrorException =
        HttpClientErrorException.create(HttpStatus.TOO_MANY_REQUESTS, "Too Many Requests", HttpHeaders(), ByteArray(0), null)

    private fun serviceUnavailable(): HttpServerErrorException =
        HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "Service Unavailable", HttpHeaders(), ByteArray(0), null)

    private fun createBattleResponse(playerTag: String) =
        BattleResponse(
            battleTime = OffsetDateTime.parse("2026-04-01T10:00:00Z"),
            event = EventResponse(id = 15000001L, mode = "knockout", modeId = 20, map = "Test Map"),
            battle =
                BattleResultResponse(
                    mode = "knockout",
                    type = "ranked",
                    result = "victory",
                    duration = 117,
                    rank = null,
                    trophyChange = 8,
                    starPlayer = null,
                    teams = listOf(listOf(createBattlePlayer(playerTag)), listOf(createBattlePlayer("#ENEMY"))),
                    players = null,
                ),
        )

    private fun createBattlePlayer(tag: String) =
        BattleResultPlayerResponse(
            tag = tag,
            name = "Test",
            brawler = BattleResultBrawlerResponse(id = 16000000L, name = "SHELLY", power = 11, trophies = 500, trophyChange = 8),
            brawlers = null,
        )

    private fun createPlayerResponse(tag: String) =
        PlayerResponse(
            tag = tag,
            name = "Test",
            nameColor = "0xff0000ff",
            icon = PlayerIconResponse(id = 1L),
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
            brawlers = emptyList<BrawlerStatResponse>(),
        )
}
