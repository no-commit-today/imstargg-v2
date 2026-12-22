package com.imstargg.infrastructure.db.core.statistics.percentile.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.core.enums.PlayerPercentileMetric
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileDistributionEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileGenerationEntity
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
import java.time.Instant

class PlayerPercentileGenerationJpaRepositoryTest(
    private val sut: PlayerPercentileGenerationJpaRepository,
    private val distributionRepository: PlayerPercentileDistributionJpaRepository,
    private val entityManager: EntityManager,
) : DbCoreContextTest() {
    private val t = Instant.parse("2026-12-12T00:00:00Z")

    private fun generation(referenceAt: Instant) =
        PlayerPercentileGenerationEntity(
            referenceAt = referenceAt,
            trophyWindowHours = 168,
            rankedSeasonId = null,
            rankedWindowHours = null,
        )

    private fun distribution(
        generationId: Long,
        metric: PlayerPercentileMetric = PlayerPercentileMetric.TROPHY,
        brawlerBrawlStarsId: Long = 0,
        counts: Map<Int, Long> = mapOf(1000 to 3L),
    ) = PlayerPercentileDistributionEntity(
        generationId = generationId,
        metric = metric,
        brawlerBrawlStarsId = brawlerBrawlStarsId,
        denominator = counts.values.sum(),
        sampleCount = counts.values.sum(),
        counts = counts,
    )

    @Test
    fun `기준 시각이 같은 세대를 둘 넣을 수 있다`() {
        // given
        sut.saveAndFlush(generation(t))
        sut.saveAndFlush(generation(t))
        entityManager.clear()

        // when
        val result = sut.findAll()

        // then
        assertThat(result).hasSize(2)
        assertThat(result.map { it.id }.distinct()).hasSize(2)
    }

    @Test
    fun `가장 새 세대는 기준 시각이 가장 늦은 것이다`() {
        // given
        val late = sut.saveAndFlush(generation(t.plusSeconds(3600)))
        sut.saveAndFlush(generation(t))
        entityManager.clear()

        // when
        val result = sut.findTopByOrderByReferenceAtDescIdDesc()

        // then
        assertThat(result!!.id).isEqualTo(late.id)
    }

    @Test
    fun `기준 시각이 같으면 번호가 큰 세대가 가장 새 것이다`() {
        // given
        sut.saveAndFlush(generation(t))
        val second = sut.saveAndFlush(generation(t))
        entityManager.clear()

        // when
        val result = sut.findTopByOrderByReferenceAtDescIdDesc()
        val all = sut.findAllByOrderByReferenceAtDescIdDesc()

        // then
        assertThat(result!!.id).isEqualTo(second.id)
        assertThat(all.first().id).isEqualTo(second.id)
    }

    @Test
    fun `한 세대의 분포 줄을 모두 읽는다`() {
        // given
        val generation = sut.saveAndFlush(generation(t))
        val other = sut.saveAndFlush(generation(t.plusSeconds(60)))
        distributionRepository.saveAll(
            listOf(
                distribution(generation.id!!, PlayerPercentileMetric.TROPHY),
                distribution(
                    generationId = generation.id!!,
                    metric = PlayerPercentileMetric.BRAWLER_TROPHY,
                    brawlerBrawlStarsId = 16000000,
                ),
                distribution(other.id!!, PlayerPercentileMetric.TROPHY),
            ),
        )
        distributionRepository.flush()
        entityManager.clear()

        // when
        val result = distributionRepository.findAllByGenerationId(generation.id!!)

        // then
        assertThat(result).hasSize(2)
        assertThat(result.map { it.metric })
            .containsExactlyInAnyOrder(PlayerPercentileMetric.TROPHY, PlayerPercentileMetric.BRAWLER_TROPHY)
        assertThat(result.map { it.generationId }.distinct()).containsExactly(generation.id)
    }

    @Test
    fun `지울 세대의 분포 줄은 ID 만 읽어 한 번에 지운다`() {
        // given
        val old = sut.saveAndFlush(generation(t))
        val kept = sut.saveAndFlush(generation(t.plusSeconds(60)))
        distributionRepository.saveAll(
            listOf(
                distribution(old.id!!, PlayerPercentileMetric.TROPHY),
                distribution(old.id!!, PlayerPercentileMetric.RANKED),
                distribution(kept.id!!, PlayerPercentileMetric.TROPHY),
            ),
        )
        distributionRepository.flush()
        entityManager.clear()

        // when
        val ids = distributionRepository.findAllByGenerationIdIn(listOf(old.id!!)).map { it.id }
        distributionRepository.deleteAllByIdInBatch(ids)
        entityManager.clear()

        // then
        assertThat(ids).hasSize(2)
        assertThat(distributionRepository.findAllByGenerationId(old.id!!)).isEmpty()
        assertThat(distributionRepository.findAllByGenerationId(kept.id!!)).hasSize(1)
    }

    @Test
    fun `한 세대에 같은 지표와 브롤러를 두 번 넣지 못한다`() {
        // given
        val generation = sut.saveAndFlush(generation(t))
        distributionRepository.saveAndFlush(distribution(generation.id!!))

        // when, then
        assertThatThrownBy {
            distributionRepository.saveAndFlush(distribution(generation.id!!))
        }.isInstanceOf(DataIntegrityViolationException::class.java)
    }

    @Test
    fun `값 15만 가지의 분포를 넣고 같은 값으로 읽는다`() {
        // given
        val generation = sut.saveAndFlush(generation(t))
        val counts = (1..150_000).associateWith { it.toLong() }
        distributionRepository.saveAndFlush(distribution(generation.id!!, counts = counts))
        entityManager.clear()

        // when
        val result = distributionRepository.findAllByGenerationId(generation.id!!).single()

        // then
        assertThat(result.counts).isEqualTo(counts)
        assertThat(result.denominator).isEqualTo(counts.values.sum())
    }

    @Test
    fun `계정 수가 21억을 넘어도 같은 값으로 읽는다`() {
        // given
        val generation = sut.saveAndFlush(generation(t))
        val big = Int.MAX_VALUE.toLong() + 5
        distributionRepository.saveAndFlush(distribution(generation.id!!, counts = mapOf(1 to big, 2 to 1L)))
        entityManager.clear()

        // when
        val result = distributionRepository.findAllByGenerationId(generation.id!!).single()

        // then
        assertThat(result.counts[1]).isEqualTo(big)
        assertThat(result.denominator).isEqualTo(big + 1)
    }
}
