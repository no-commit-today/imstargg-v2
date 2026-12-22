package com.imstargg.api.statistics.implement.percentile

import com.imstargg.CoreApiContextTest
import com.imstargg.api.statistics.domain.percentile.PlayerPercentileAccount
import com.imstargg.api.statistics.domain.percentile.PlayerPercentiles
import com.imstargg.core.enums.PlayerPercentileMetric
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileDistributionEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileGenerationEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileDistributionJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileGenerationJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import java.time.Instant

class PlayerPercentileGenerationRepositoryTest(
    private val sut: PlayerPercentileGenerationRepository,
    private val cleanUp: CleanUp,
    private val generationJpaRepository: PlayerPercentileGenerationJpaRepository,
    private val distributionJpaRepository: PlayerPercentileDistributionJpaRepository,
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
    }

    @Test
    fun `세대가 없으면 번호도 세대도 없다`() {
        // when
        val latestId = sut.findLatestId()
        val generation = sut.find(1L)

        // then
        assertThat(latestId).isNull()
        assertThat(generation).isNull()
    }

    @Test
    fun `기준 시각이 가장 늦은 세대가 가장 새 세대다 - 같으면 번호가 큰 것`() {
        // given
        val old = generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T01:00:00Z"))
        val late1 = generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T02:00:00Z"))
        val late2 = generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T02:00:00Z"))

        // when
        val result = sut.findLatestId()

        // then
        assertThat(result).isEqualTo(late2.id).isNotEqualTo(old.id).isNotEqualTo(late1.id)
    }

    @Test
    fun `세대의 분포 줄을 지표와 브롤러로 나눠 싣는다`() {
        // given
        val gen =
            generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T02:00:00Z", rankedSeasonId = 51))
        val other = generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T01:00:00Z"))
        distributionJpaRepository.saveAll(
            listOf(
                distributionEntity(
                    generationId = gen.id!!,
                    metric = PlayerPercentileMetric.TROPHY,
                    brawlerBrawlStarsId = 0L,
                    denominator = 1_000,
                    counts = mapOf(0 to 400L, 500 to 600L),
                ),
                distributionEntity(
                    generationId = gen.id!!,
                    metric = PlayerPercentileMetric.RANKED,
                    brawlerBrawlStarsId = 0L,
                    denominator = 1_000,
                    counts = mapOf(3000 to 700L, 3200 to 300L),
                ),
                distributionEntity(
                    generationId = gen.id!!,
                    metric = PlayerPercentileMetric.BRAWLER_TROPHY,
                    brawlerBrawlStarsId = 16000000L,
                    denominator = 1_000,
                    counts = mapOf(0 to 500L, 300 to 500L),
                ),
                distributionEntity(
                    generationId = other.id!!,
                    metric = PlayerPercentileMetric.TROPHY,
                    brawlerBrawlStarsId = 0L,
                    denominator = 1_000,
                    counts = mapOf(0 to 1_000L),
                ),
            ),
        )

        // when
        val result = sut.find(gen.id!!)!!

        // then
        assertThat(result.id).isEqualTo(gen.id)
        assertThat(result.rankedSeasonId).isEqualTo(51)
        val percentiles = result.percentilesOf(account())
        assertThat(percentiles.trophy).isEqualByComparingTo("60.00")
        assertThat(percentiles.ranked).isEqualByComparingTo("30.00")
        assertThat(percentiles.brawlerTrophies[16000000L]).isEqualByComparingTo("50.00")
    }

    @Test
    fun `분포 줄이 없는 세대는 값 없는 세대로 읽힌다`() {
        // given
        val gen =
            generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T02:00:00Z", rankedSeasonId = null))

        // when
        val result = sut.find(gen.id!!)!!

        // then
        assertThat(result.percentilesOf(account())).isEqualTo(PlayerPercentiles.EMPTY)
    }

    @Test
    fun `표본의 계정 수가 하한 미만이면 분모가 커도 값이 없다`() {
        // given
        val generationId = saveWeightedTrophyGeneration(sampleCount = 999)

        // when
        val result = sut.find(generationId)!!

        // then
        assertThat(result.percentilesOf(account()).trophy).isNull()
    }

    @Test
    fun `표본의 계정 수가 없는 옛 세대는 분모로 하한을 따진다`() {
        // given
        val generationId = saveWeightedTrophyGeneration(sampleCount = null)

        // when
        val result = sut.find(generationId)!!

        // then
        assertThat(result.percentilesOf(account()).trophy).isEqualByComparingTo("60.00")
    }

    /** 총 트로피 한 줄만 있는 세대. 분모는 1,000만이다. */
    private fun saveWeightedTrophyGeneration(sampleCount: Long?): Long {
        val generationId = generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T02:00:00Z")).id!!
        distributionJpaRepository.save(
            distributionEntity(
                generationId = generationId,
                metric = PlayerPercentileMetric.TROPHY,
                brawlerBrawlStarsId = 0L,
                denominator = 10_000_000,
                counts = mapOf(0 to 4_000_000L, 500 to 6_000_000L),
                sampleCount = sampleCount,
            ),
        )
        return generationId
    }

    private fun generationEntity(
        referenceAt: String,
        rankedSeasonId: Int? = 51,
    ) = PlayerPercentileGenerationEntity(
        referenceAt = Instant.parse(referenceAt),
        trophyWindowHours = 168,
        rankedSeasonId = rankedSeasonId,
        rankedWindowHours = rankedSeasonId?.let { 24 },
    )

    private fun distributionEntity(
        generationId: Long,
        metric: PlayerPercentileMetric,
        brawlerBrawlStarsId: Long,
        denominator: Long,
        counts: Map<Int, Long>,
        sampleCount: Long? = denominator,
    ) = PlayerPercentileDistributionEntity(
        generationId = generationId,
        metric = metric,
        brawlerBrawlStarsId = brawlerBrawlStarsId,
        denominator = denominator,
        sampleCount = sampleCount,
        counts = counts,
    )

    private fun account() =
        PlayerPercentileAccount(
            trophies = 500,
            highestTrophies = 600,
            expLevel = 10,
            victories3vs3 = 1,
            victoriesSolo = 0,
            victoriesDuo = 0,
            rankedSeasonId = 51,
            rankedRank = 10,
            rankedElo = 3200,
            highestSeasonRankedElo = 3400,
            brawlerTrophies = mapOf(16000000L to 300),
        )
}
