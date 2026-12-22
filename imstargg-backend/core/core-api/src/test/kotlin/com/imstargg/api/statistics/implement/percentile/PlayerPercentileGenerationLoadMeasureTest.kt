package com.imstargg.api.statistics.implement.percentile

import com.imstargg.CoreApiContextTest
import com.imstargg.api.statistics.domain.percentile.PlayerPercentileGeneration
import com.imstargg.core.enums.PlayerPercentileMetric
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileDistributionEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileGenerationEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileDistributionJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileGenerationJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import io.github.oshai.kotlinlogging.KotlinLogging
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import java.time.Instant

private val log = KotlinLogging.logger {}

/**
 * 운영 풀 크기의 한 세대(값 가짓수의 합 521,700)를 읽는 시간과, 읽은 세대가 드는 힙을 잰다.
 * 크기는 docs/player-percentile-measure.md 의 잰 값(총 트로피 15만 가지, 경쟁전 1.2만 가지, 브롤러 109줄에 3,300 가지씩)이다.
 * CleanUp.all() 이 테이블을 비우므로 임시 DB 에서만 돌린다(docs/player-percentile.md 7.4).
 */
@Tag("develop")
class PlayerPercentileGenerationLoadMeasureTest(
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
    fun `운영 크기의 한 세대를 읽는 시간과 든 힙을 잰다`() {
        // given
        val generationId = saveProductionSizeGeneration()

        // when
        var generation: PlayerPercentileGeneration? = null
        val elapsedMillis =
            (1..READ_COUNT).map {
                val startedAt = System.nanoTime()
                generation = sut.find(generationId)
                (System.nanoTime() - startedAt) / 1_000_000
            }
        val heldHeapBytes = usedHeapAfterGc()
        // 힙을 잰 뒤까지 세대를 든다
        val readId = generation?.id
        generation = null
        val releasedHeapBytes = usedHeapAfterGc()

        log.info {
            "[백분위 세대 읽기 측정] readMillis=${elapsedMillis.joinToString(",")} " +
                "heldHeapMb=${heldHeapBytes.toMb()} releasedHeapMb=${releasedHeapBytes.toMb()} " +
                "generationHeapMb=${(heldHeapBytes - releasedHeapBytes).toMb()} " +
                "maxHeapMb=${Runtime.getRuntime().maxMemory().toMb()}"
        }

        // then
        assertThat(readId).isEqualTo(generationId)
    }

    // 넣을 묶음은 이 함수 안에서만 들어 잴 때는 남지 않는다
    private fun saveProductionSizeGeneration(): Long {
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
                    valueCount = TROPHY_VALUE_COUNT,
                ),
                distributionEntity(
                    generationId = generationId,
                    metric = PlayerPercentileMetric.RANKED,
                    brawlerBrawlStarsId = 0L,
                    valueCount = RANKED_VALUE_COUNT,
                ),
            ),
        )
        (0 until BRAWLER_COUNT).forEach { i ->
            distributionJpaRepository.save(
                distributionEntity(
                    generationId = generationId,
                    metric = PlayerPercentileMetric.BRAWLER_TROPHY,
                    brawlerBrawlStarsId = FIRST_BRAWLER_ID + i,
                    valueCount = BRAWLER_VALUE_COUNT,
                ),
            )
        }
        return generationId
    }

    private fun distributionEntity(
        generationId: Long,
        metric: PlayerPercentileMetric,
        brawlerBrawlStarsId: Long,
        valueCount: Int,
    ) = PlayerPercentileDistributionEntity(
        generationId = generationId,
        metric = metric,
        brawlerBrawlStarsId = brawlerBrawlStarsId,
        denominator = DENOMINATOR,
        sampleCount = DENOMINATOR,
        counts = (0 until valueCount).associateWith { 1L },
    )

    private fun usedHeapAfterGc(): Long {
        System.gc()
        val runtime = Runtime.getRuntime()
        return runtime.totalMemory() - runtime.freeMemory()
    }

    private fun Long.toMb(): String = "%.1f".format(this / (1024.0 * 1024.0))

    companion object {
        private const val READ_COUNT = 5
        private const val TROPHY_VALUE_COUNT = 150_000
        private const val RANKED_VALUE_COUNT = 12_000
        private const val BRAWLER_VALUE_COUNT = 3_300
        private const val BRAWLER_COUNT = 109
        private const val FIRST_BRAWLER_ID = 16_000_000L
        private const val DENOMINATOR = 3_000_000L
    }
}
