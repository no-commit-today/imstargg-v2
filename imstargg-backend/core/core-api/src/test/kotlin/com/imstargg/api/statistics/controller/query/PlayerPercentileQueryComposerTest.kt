package com.imstargg.api.statistics.controller.query

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.statistics.controller.response.PlayerBrawlerPercentileResponse
import com.imstargg.api.statistics.controller.response.PlayerPercentileResponse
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
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
    }

    @Test
    fun `플레이어의 저장된 값으로 세 값을 낸다`() {
        // given
        saveGeneration()
        savePlayerBrawler(savePlayer(), brawlerBrawlStarsId = 16000000L, trophies = 300)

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
            savePlayer(aMe().withStatus(PlayerStatus.DELETED)),
            brawlerBrawlStarsId = 16000000L,
            trophies = 300,
        )

        // when
        val result = sut.getPercentile(BrawlStarsTag("#ME"))

        // then
        assertThat(result).isEqualTo(PlayerPercentileResponse.EMPTY)
    }

    @Test
    fun `세대가 없으면 값 없음이다`() {
        // given
        savePlayerBrawler(savePlayer(), brawlerBrawlStarsId = 16000000L, trophies = 300)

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
        savePlayerBrawler(player, brawlerBrawlStarsId = 16000000L, trophies = 300)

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
        savePlayerBrawler(player, brawlerBrawlStarsId = 16000000L, trophies = 300)
        savePlayerBrawler(player, brawlerBrawlStarsId = 16999999L, trophies = 300)

        // when
        val result = sut.getPercentile(BrawlStarsTag("#ME"))

        // then
        assertThat(result.brawlers.map { it.brawlerId }).contains(16999999L)
    }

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
        counts = counts,
    )
}
