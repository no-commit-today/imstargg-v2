package com.imstargg.api.statistics.controller.query

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.statistics.controller.response.PlayerBrawlerPercentileResponse
import com.imstargg.api.statistics.controller.response.PlayerPercentileResponse
import com.imstargg.api.statistics.implement.percentile.PlayerPercentileGenerationRepositoryWithCache
import com.imstargg.core.enums.PlayerPercentileMetric
import com.imstargg.core.enums.PlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerRankedRankEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileDistributionEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileGenerationEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileDistributionJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileGenerationJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.PlayerBrawlerEntityFixture.Companion.aPlayerBrawlerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import java.time.Instant

class PlayerPercentileQueryComposerTest(
    private val sut: PlayerPercentileQueryComposer,
    private val cleanUp: CleanUp,
    private val playerJpaRepository: PlayerJpaRepository,
    private val playerBrawlerJpaRepository: PlayerBrawlerJpaRepository,
    private val generationJpaRepository: PlayerPercentileGenerationJpaRepository,
    private val distributionJpaRepository: PlayerPercentileDistributionJpaRepository,
    private val generationRepositoryWithCache: PlayerPercentileGenerationRepositoryWithCache,
) : CoreApiContextTest() {
    // 홀더는 캐시된 컨텍스트에 걸친 싱글턴이고 요청은 DB 를 읽지 않는다. 지운 뒤와 넣은 뒤에 직접 읽혀 든 세대를 DB 와 맞춘다
    @BeforeEach
    fun setUp() {
        cleanUp.all()
        generationRepositoryWithCache.readLatest()
    }

    @Test
    fun `플레이어의 저장된 값으로 세 값을 낸다`() {
        // given
        saveGeneration()
        savePlayerBrawler(player = savePlayer(), brawlerBrawlStarsId = 16000000L, trophies = 300)
        generationRepositoryWithCache.readLatest()

        // when
        val result = sut.getPercentile(BrawlStarsTag("#ME"))

        // then
        assertThat(result.trophy).isEqualTo("60.00")
        assertThat(result.ranked).isEqualTo("30.00")
        assertThat(result.brawlers).containsExactly(PlayerBrawlerPercentileResponse(brawlerId = 16000000L, trophy = "50.00"))
    }

    @Test
    fun `없는 플레이어는 값 없음이다`() {
        // given
        saveGeneration()
        generationRepositoryWithCache.readLatest()

        // when
        val result = sut.getPercentile(BrawlStarsTag("#NONE"))

        // then
        assertThat(result).isEqualTo(PlayerPercentileResponse.EMPTY)
    }

    @Test
    fun `삭제된 플레이어는 값 없음이다`() {
        // given
        saveGeneration()
        savePlayerBrawler(
            player = savePlayer(aMe().withStatus(PlayerStatus.DELETED)),
            brawlerBrawlStarsId = 16000000L,
            trophies = 300,
        )
        generationRepositoryWithCache.readLatest()

        // when
        val result = sut.getPercentile(BrawlStarsTag("#ME"))

        // then
        assertThat(result).isEqualTo(PlayerPercentileResponse.EMPTY)
    }

    @Test
    fun `세대가 없으면 값 없음이다`() {
        // given
        savePlayerBrawler(player = savePlayer(), brawlerBrawlStarsId = 16000000L, trophies = 300)
        generationRepositoryWithCache.readLatest()

        // when
        val result = sut.getPercentile(BrawlStarsTag("#ME"))

        // then
        assertThat(result).isEqualTo(PlayerPercentileResponse.EMPTY)
    }

    @Test
    fun `랭크를 받지 못한 플레이어도 점수가 있으면 경쟁전 값을 낸다`() {
        // given
        saveGeneration()
        val player =
            savePlayer(
                aMe()
                    .withRankedRank(PlayerRankedRankEmbeddable())
                    .withRankedElo(3200)
                    .withHighestSeasonRankedElo(3200),
            )
        savePlayerBrawler(player = player, brawlerBrawlStarsId = 16000000L, trophies = 300)
        generationRepositoryWithCache.readLatest()

        // when
        val result = sut.getPercentile(BrawlStarsTag("#ME"))

        // then
        assertThat(result.ranked).isEqualTo("30.00")
    }

    @Test
    fun `보유 브롤러 줄이 없어도 총 트로피 값은 낸다`() {
        // given
        saveGeneration()
        savePlayer()
        generationRepositoryWithCache.readLatest()

        // when
        val result = sut.getPercentile(BrawlStarsTag("#ME"))

        // then
        assertThat(result.trophy).isEqualTo("60.00")
        assertThat(result.brawlers).isEmpty()
    }

    @Test
    fun `등록되지 않은 브롤러의 보유 줄도 분포가 있으면 싣는다`() {
        // given
        val generationId = saveGeneration()
        distributionJpaRepository.save(
            distributionEntity(
                generationId = generationId,
                metric = PlayerPercentileMetric.BRAWLER_TROPHY,
                brawlerBrawlStarsId = 16999999L,
                counts = mapOf(0 to 500L, 300 to 500L),
            ),
        )
        val player = savePlayer()
        savePlayerBrawler(player = player, brawlerBrawlStarsId = 16000000L, trophies = 300)
        savePlayerBrawler(player = player, brawlerBrawlStarsId = 16999999L, trophies = 300)
        generationRepositoryWithCache.readLatest()

        // when
        val result = sut.getPercentile(BrawlStarsTag("#ME"))

        // then
        assertThat(result.brawlers.map { it.brawlerId }).contains(16999999L)
    }

    @Test
    fun `빈 계정은 값 없음이고 판정 값 하나만 달라도 빈 계정이 아니다`() {
        // given
        saveGeneration()
        val variations: List<Pair<String, (PlayerEntityFixture) -> PlayerEntityFixture>> =
            listOf(
                "#HIGHEST" to { it.withHighestTrophies(100) },
                "#LEVEL" to { it.withExpLevel(2) },
                "#WIN3VS3" to { it.withVictories3vs3(1) },
                "#WINSOLO" to { it.withVictoriesSolo(1) },
                "#WINDUO" to { it.withVictoriesDuo(1) },
            )
        savePlayerBrawler(player = savePlayer(anEmptyAccount("#EMPTY")), brawlerBrawlStarsId = 16000000L, trophies = 0)
        variations.forEach { (tag, change) ->
            savePlayerBrawler(player = savePlayer(change(anEmptyAccount(tag))), brawlerBrawlStarsId = 16000000L, trophies = 0)
        }
        val twoBrawlers = savePlayer(anEmptyAccount("#BRAWLERS"))
        savePlayerBrawler(player = twoBrawlers, brawlerBrawlStarsId = 16000000L, trophies = 0)
        savePlayerBrawler(player = twoBrawlers, brawlerBrawlStarsId = 16000001L, trophies = 0)
        generationRepositoryWithCache.readLatest()

        // when
        val empty = sut.getPercentile(BrawlStarsTag("#EMPTY"))
        val notEmpty = (variations.map { it.first } + "#BRAWLERS").associateWith { sut.getPercentile(BrawlStarsTag(it)) }

        // then
        assertThat(empty).isEqualTo(PlayerPercentileResponse.EMPTY)
        // 트로피 0 은 모든 계정이 같거나 높다
        notEmpty.forEach { (tag, result) -> assertThat(result.trophy).`as`(tag).isEqualTo("100.00") }
    }

    @Test
    fun `랭크의 시작 점수에 머문 미참가는 경쟁전 값이 없고 시즌 최고가 다르면 참가다`() {
        // given
        saveGeneration()
        val stayed =
            savePlayer(
                aMe()
                    .withBrawlStarsTag("#STAYED")
                    .withRankedRank(PlayerRankedRankEmbeddable(value = 10, name = "DIAMOND_1"))
                    .withRankedElo(3000)
                    .withHighestSeasonRankedElo(3000),
            )
        savePlayerBrawler(player = stayed, brawlerBrawlStarsId = 16000000L, trophies = 300)
        val played =
            savePlayer(
                aMe()
                    .withBrawlStarsTag("#PLAYED")
                    .withRankedRank(PlayerRankedRankEmbeddable(value = 10, name = "DIAMOND_1"))
                    .withRankedElo(3000)
                    .withHighestSeasonRankedElo(3400),
            )
        savePlayerBrawler(player = played, brawlerBrawlStarsId = 16000000L, trophies = 300)
        generationRepositoryWithCache.readLatest()

        // when
        val stayedResult = sut.getPercentile(BrawlStarsTag("#STAYED"))
        val playedResult = sut.getPercentile(BrawlStarsTag("#PLAYED"))

        // then
        assertThat(stayedResult.ranked).isNull()
        assertThat(stayedResult.trophy).isEqualTo("60.00")
        assertThat(playedResult.ranked).isEqualTo("100.00")
    }

    @Test
    fun `랭크를 받지 못하고 점수가 0 인 플레이어는 경쟁전 값이 없다`() {
        // given
        saveGeneration()
        val player =
            savePlayer(
                aMe()
                    .withRankedRank(PlayerRankedRankEmbeddable())
                    .withRankedElo(0)
                    .withHighestSeasonRankedElo(0),
            )
        savePlayerBrawler(player = player, brawlerBrawlStarsId = 16000000L, trophies = 300)
        generationRepositoryWithCache.readLatest()

        // when
        val result = sut.getPercentile(BrawlStarsTag("#ME"))

        // then
        assertThat(result.ranked).isNull()
        assertThat(result.trophy).isEqualTo("60.00")
    }

    private fun anEmptyAccount(tag: String): PlayerEntityFixture =
        aPlayerEntity()
            .withBrawlStarsTag(tag)
            .withTrophies(0)
            .withHighestTrophies(0)
            .withExpLevel(1)
            .withVictories3vs3(0)
            .withVictoriesSolo(0)
            .withVictoriesDuo(0)

    private fun aMe(): PlayerEntityFixture =
        aPlayerEntity()
            .withBrawlStarsTag("#ME")
            .withTrophies(500)
            .withHighestTrophies(600)
            .withExpLevel(10)
            .withVictories3vs3(1)
            .withVictoriesSolo(0)
            .withVictoriesDuo(0)
            .withRankedSeasonId(51)
            .withRankedRank(PlayerRankedRankEmbeddable(value = 10, name = "DIAMOND_1"))
            .withRankedElo(3200)
            .withHighestSeasonRankedElo(3400)

    private fun savePlayer(fixture: PlayerEntityFixture = aMe()): PlayerEntity = playerJpaRepository.save(fixture.build())

    private fun savePlayerBrawler(
        player: PlayerEntity,
        brawlerBrawlStarsId: Long,
        trophies: Int,
    ) {
        playerBrawlerJpaRepository.save(
            aPlayerBrawlerEntity()
                .withPlayer(player)
                .withBrawlerBrawlStarsId(brawlerBrawlStarsId)
                .withTrophies(trophies)
                .build(),
        )
    }

    private fun saveGeneration(): Long {
        val generationId =
            generationJpaRepository
                .save(
                    PlayerPercentileGenerationEntity(
                        referenceAt = Instant.parse("2026-12-13T02:00:00Z"),
                        trophyWindowHours = 168,
                        rankedSeasonId = 51,
                        rankedWindowHours = 24,
                    ),
                ).id!!
        distributionJpaRepository.saveAll(
            listOf(
                distributionEntity(
                    generationId = generationId,
                    metric = PlayerPercentileMetric.TROPHY,
                    brawlerBrawlStarsId = 0L,
                    counts = mapOf(0 to 400L, 500 to 600L),
                ),
                distributionEntity(
                    generationId = generationId,
                    metric = PlayerPercentileMetric.RANKED,
                    brawlerBrawlStarsId = 0L,
                    counts = mapOf(3000 to 700L, 3200 to 300L),
                ),
                distributionEntity(
                    generationId = generationId,
                    metric = PlayerPercentileMetric.BRAWLER_TROPHY,
                    brawlerBrawlStarsId = 16000000L,
                    counts = mapOf(0 to 500L, 300 to 500L),
                ),
            ),
        )
        return generationId
    }

    private fun distributionEntity(
        generationId: Long,
        metric: PlayerPercentileMetric,
        brawlerBrawlStarsId: Long,
        counts: Map<Int, Long>,
    ) = PlayerPercentileDistributionEntity(
        generationId = generationId,
        metric = metric,
        brawlerBrawlStarsId = brawlerBrawlStarsId,
        denominator = counts.values.sum(),
        sampleCount = counts.values.sum(),
        counts = counts,
    )
}
