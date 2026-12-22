package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileDistribution
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileGenerationDraft
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileRankedWindow
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileWeights
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.core.enums.PlayerPercentileMetric
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileDistributionEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileRankedSeasonEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileDistributionJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileGenerationJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileRankedSeasonJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import io.mockk.every
import io.mockk.mockk
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Duration
import java.time.Instant
import java.util.TreeMap

class PlayerPercentileGenerationWriterTest(
    private val sut: PlayerPercentileGenerationWriter,
    private val generationRepository: PlayerPercentileGenerationJpaRepository,
    private val distributionRepository: PlayerPercentileDistributionJpaRepository,
    private val rankedSeasonRepository: PlayerPercentileRankedSeasonJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
    private val properties: PlayerPercentileProperties,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val baseAt = Instant.parse("2026-12-11T00:00:00Z")

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `세대 한 줄과 지표마다의 분포 줄을 쓴다`() {
        // given
        val draft =
            draft(
                referenceAt = baseAt,
                rankedWindow = rankedWindow(rankedSeasonId = 51, firstSeenAt = at(-30), windowHours = 8, firstSeen = false),
                // 가중한 분포라 분모(30)와 표본의 계정 수(3)가 다르다
                trophy = PlayerPercentileDistribution(sortedMapOf(54000 to 20L, 61000 to 10L), sampleCount = 3),
                ranked = distribution(1800 to 4L),
                brawlerTrophies =
                    mapOf(
                        16000000L to distribution(0 to 3L, 800 to 1L),
                        16000001L to distribution(512 to 2L),
                    ),
            )

        // when
        val generationId = sut.write(draft)

        // then
        val generation = generationRepository.findAll().single()
        assertThat(generation.id).isEqualTo(generationId)
        assertThat(generation.referenceAt).isEqualTo(baseAt)
        assertThat(generation.trophyWindowHours).isEqualTo(168)
        assertThat(generation.rankedSeasonId).isEqualTo(51)
        assertThat(generation.rankedWindowHours).isEqualTo(8)
        assertThat(distributionStates(generationId)).containsExactlyInAnyOrder(
            listOf(PlayerPercentileMetric.TROPHY, 0L, 30L, 3L, mapOf(54000 to 20L, 61000 to 10L)),
            listOf(PlayerPercentileMetric.RANKED, 0L, 4L, 4L, mapOf(1800 to 4L)),
            listOf(PlayerPercentileMetric.BRAWLER_TROPHY, 16000000L, 4L, 4L, mapOf(0 to 3L, 800 to 1L)),
            listOf(PlayerPercentileMetric.BRAWLER_TROPHY, 16000001L, 2L, 2L, mapOf(512 to 2L)),
        )
    }

    @Test
    fun `경쟁전이 없으면 경쟁전 줄을 쓰지 않는다`() {
        // given
        val draft =
            draft(
                referenceAt = baseAt,
                rankedWindow = null,
                trophy = distribution(54000 to 1L),
                ranked = null,
                brawlerTrophies = mapOf(16000000L to distribution(800 to 1L)),
            )

        // when
        val generationId = sut.write(draft)

        // then
        val generation = generationRepository.findAll().single()
        assertThat(generation.rankedSeasonId).isNull()
        assertThat(generation.rankedWindowHours).isNull()
        assertThat(distributionStates(generationId).map { it[0] })
            .containsExactlyInAnyOrder(PlayerPercentileMetric.TROPHY, PlayerPercentileMetric.BRAWLER_TROPHY)
        assertThat(rankedSeasonRepository.count()).isZero()
    }

    @Test
    fun `셀 것이 없어도 세대가 난다`() {
        // given
        val draft =
            draft(
                referenceAt = baseAt,
                rankedWindow = null,
                trophy = distribution(),
                ranked = null,
                brawlerTrophies = emptyMap(),
            )

        // when
        val generationId = sut.write(draft)

        // then
        assertThat(generationRepository.findAll().map { it.id }).containsExactly(generationId)
        assertThat(distributionStates(generationId)).containsExactly(
            listOf(PlayerPercentileMetric.TROPHY, 0L, 0L, 0L, emptyMap<Int, Long>()),
        )
    }

    @Test
    fun `처음 본 시즌을 기록한다`() {
        // given
        // 기록이 하나도 없던 첫 실행에서 본 시즌은 처음 보인 때를 모른다
        val firstRun =
            rankedDraft(
                referenceAt = baseAt,
                rankedWindow = rankedWindow(rankedSeasonId = 50, firstSeenAt = null, windowHours = 24, firstSeen = true),
            )
        val newSeason =
            rankedDraft(
                referenceAt = at(60),
                rankedWindow = rankedWindow(rankedSeasonId = 51, firstSeenAt = at(60), windowHours = 1, firstSeen = true),
            )

        // when
        sut.write(firstRun)
        sut.write(newSeason)

        // then
        assertThat(seasonStates()).containsExactly(50 to null, 51 to at(60))
    }

    @Test
    fun `이미 기록된 시즌의 처음 보인 때를 바꾸지 않는다`() {
        // given
        rankedSeasonRepository.save(PlayerPercentileRankedSeasonEntity(rankedSeasonId = 51, firstSeenAt = at(-120)))
        val draft =
            rankedDraft(
                referenceAt = baseAt,
                rankedWindow = rankedWindow(rankedSeasonId = 51, firstSeenAt = at(-120), windowHours = 1, firstSeen = false),
            )

        // when
        sut.write(draft)

        // then
        assertThat(seasonStates()).containsExactly(51 to at(-120))
    }

    @Test
    fun `남길 수를 넘은 세대와 그 분포를 지운다`() {
        // given
        val keepingSut = writer(keepGenerations = 2)
        val oldest = keepingSut.write(trophyDraft(referenceAt = at(0)))
        val middle = keepingSut.write(trophyDraft(referenceAt = at(60)))

        // when
        val newest = keepingSut.write(trophyDraft(referenceAt = at(120)))

        // then
        assertThat(generationRepository.findAll().map { it.id }).containsExactlyInAnyOrder(middle, newest)
        assertThat(distributionRepository.findAllByGenerationId(oldest)).isEmpty()
        assertThat(distributionRepository.findAllByGenerationId(middle)).hasSize(2)
        assertThat(distributionRepository.findAllByGenerationId(newest)).hasSize(2)
    }

    @Test
    fun `남길 세대는 기준 시각이 늦은 차례로 고른다`() {
        // given
        val keepingSut = writer(keepGenerations = 2)
        val second = keepingSut.write(trophyDraft(referenceAt = at(60)))
        val third = keepingSut.write(trophyDraft(referenceAt = at(120)))

        // when
        // 겹친 실행에서 옛 기준 시각의 세대가 더 큰 번호로 늦게 난다
        val first = keepingSut.write(trophyDraft(referenceAt = at(0)))

        // then
        assertThat(generationRepository.findAll().map { it.referenceAt }).containsExactlyInAnyOrder(at(60), at(120))
        assertThat(generationRepository.findAll().map { it.id }).containsExactlyInAnyOrder(second, third)
        assertThat(distributionRepository.findAllByGenerationId(first)).isEmpty()
    }

    @Test
    fun `분포 줄을 쓰다 실패하면 세대 줄도 남지 않는다`() {
        // given
        // 분포 줄을 진짜 저장소로 넣고 DB 에 내보낸 뒤 실패한다. 세대 줄과 시즌 기록은 그 앞에 이미 들어가 있다
        val failingDistributionRepository = mockk<PlayerPercentileDistributionJpaRepository>()
        every { failingDistributionRepository.saveAll(any<Iterable<PlayerPercentileDistributionEntity>>()) } answers {
            distributionRepository.saveAll(firstArg<Iterable<PlayerPercentileDistributionEntity>>())
            distributionRepository.flush()
            throw IllegalStateException("분포 줄을 쓰다 실패")
        }
        val failingSut = writer(distributionRepository = failingDistributionRepository)
        val draft =
            rankedDraft(
                referenceAt = baseAt,
                rankedWindow = rankedWindow(rankedSeasonId = 51, firstSeenAt = baseAt, windowHours = 1, firstSeen = true),
            )

        // when, then
        assertThatThrownBy { failingSut.write(draft) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessage("분포 줄을 쓰다 실패")
        assertThat(generationRepository.count()).isZero()
        assertThat(distributionRepository.count()).isZero()
        assertThat(rankedSeasonRepository.count()).isZero()
    }

    @Test
    fun `지난 세대를 지우다 실패하면 새 세대도 남지 않는다`() {
        // given
        val kept = writer(keepGenerations = 1).write(trophyDraft(referenceAt = at(0)))
        // 분포 줄은 진짜 저장소로 쓰고, 지울 분포 줄을 읽을 때 실패한다
        val failingDistributionRepository = mockk<PlayerPercentileDistributionJpaRepository>()
        every { failingDistributionRepository.saveAll(any<Iterable<PlayerPercentileDistributionEntity>>()) } answers {
            distributionRepository.saveAll(firstArg<Iterable<PlayerPercentileDistributionEntity>>())
        }
        every { failingDistributionRepository.findAllByGenerationIdIn(any()) } throws IllegalStateException("지난 세대를 지우다 실패")
        val failingSut = writer(distributionRepository = failingDistributionRepository, keepGenerations = 1)

        // when, then
        assertThatThrownBy { failingSut.write(trophyDraft(referenceAt = at(60))) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessage("지난 세대를 지우다 실패")
        assertThat(generationRepository.findAll().map { it.id }).containsExactly(kept)
        assertThat(distributionRepository.count()).isEqualTo(2)
    }

    private fun at(minutes: Long): Instant = baseAt.plus(Duration.ofMinutes(minutes))

    private fun distribution(vararg countsByValue: Pair<Int, Long>): PlayerPercentileDistribution =
        PlayerPercentileDistribution(TreeMap(countsByValue.toMap()))

    private fun rankedWindow(
        rankedSeasonId: Int,
        firstSeenAt: Instant?,
        windowHours: Int,
        firstSeen: Boolean,
    ) = PlayerPercentileRankedWindow(
        rankedSeasonId = rankedSeasonId,
        firstSeenAt = firstSeenAt,
        seasonAgeHours = null,
        windowHours = windowHours,
        firstSeen = firstSeen,
    )

    private fun draft(
        referenceAt: Instant,
        rankedWindow: PlayerPercentileRankedWindow?,
        trophy: PlayerPercentileDistribution,
        ranked: PlayerPercentileDistribution?,
        brawlerTrophies: Map<Long, PlayerPercentileDistribution>,
    ) = PlayerPercentileGenerationDraft(
        referenceAt = referenceAt,
        trophyWindowHours = 168,
        trophyWeights = UNIT_WEIGHTS,
        rankedWindow = rankedWindow,
        rankedWeights = rankedWindow?.let { UNIT_WEIGHTS },
        trophy = trophy,
        ranked = ranked,
        brawlerTrophies = brawlerTrophies,
    )

    /** 총 트로피 한 줄과 브롤러 한 줄. */
    private fun trophyDraft(referenceAt: Instant) =
        draft(
            referenceAt = referenceAt,
            rankedWindow = null,
            trophy = distribution(54000 to 1L),
            ranked = null,
            brawlerTrophies = mapOf(16000000L to distribution(800 to 1L)),
        )

    private fun rankedDraft(
        referenceAt: Instant,
        rankedWindow: PlayerPercentileRankedWindow,
    ) = draft(
        referenceAt = referenceAt,
        rankedWindow = rankedWindow,
        trophy = distribution(54000 to 1L),
        ranked = distribution(1800 to 1L),
        brawlerTrophies = emptyMap(),
    )

    /** (지표, 브롤러, 분모, 표본의 계정 수, 값 → 계정 수). */
    private fun distributionStates(generationId: Long): List<List<Any?>> =
        distributionRepository.findAllByGenerationId(generationId).map {
            listOf(it.metric, it.brawlerBrawlStarsId, it.denominator, it.sampleCount, it.counts)
        }

    private fun seasonStates(): List<Pair<Int, Instant?>> =
        rankedSeasonRepository.findAll().sortedBy { it.rankedSeasonId }.map { it.rankedSeasonId to it.firstSeenAt }

    private fun writer(
        distributionRepository: PlayerPercentileDistributionJpaRepository = this.distributionRepository,
        keepGenerations: Int = properties.keepGenerations,
    ) = PlayerPercentileGenerationWriter(
        generationRepository = generationRepository,
        distributionRepository = distributionRepository,
        rankedSeasonRepository = rankedSeasonRepository,
        transactionRunner = transactionRunner,
        properties = properties.copy(keepGenerations = keepGenerations),
    )

    companion object {
        /** 쓰는 쪽은 가중치를 보지 않는다. */
        private val UNIT_WEIGHTS = PlayerPercentileWeights.of(poolCounts = mapOf(0 to 1L), sampleCounts = mapOf(0 to 1L))
    }
}
