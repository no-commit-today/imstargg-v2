package com.imstargg.api.statistics.implement.percentile

import com.imstargg.api.statistics.domain.percentile.PlayerPercentileDistribution
import com.imstargg.api.statistics.domain.percentile.PlayerPercentileGeneration
import com.imstargg.core.enums.PlayerPercentileMetric
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileDistributionEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileDistributionJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileGenerationJpaRepository
import org.springframework.data.repository.findByIdOrNull
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
class PlayerPercentileGenerationRepository(
    private val generationJpaRepository: PlayerPercentileGenerationJpaRepository,
    private val distributionJpaRepository: PlayerPercentileDistributionJpaRepository,
) {
    /** 가장 새 세대(기준 시각이 가장 늦고, 같으면 번호가 큰 것)의 번호. 세대가 없으면 null. */
    fun findLatestId(): Long? = generationJpaRepository.findTopByOrderByReferenceAtDescIdDesc()?.id

    /** 그 번호의 세대와 분포 줄 전부. 세대가 없으면 null. */
    @Transactional(readOnly = true)
    fun find(id: Long): PlayerPercentileGeneration? {
        val generation = generationJpaRepository.findByIdOrNull(id) ?: return null
        // 같은 세대에 총 트로피 · 경쟁전 줄은 많아야 하나씩이다(유니크 키)
        val distributionsByMetric = distributionJpaRepository.findAllByGenerationId(id).groupBy { it.metric }
        return PlayerPercentileGeneration(
            id = id,
            rankedSeasonId = generation.rankedSeasonId,
            trophy = distributionsByMetric[PlayerPercentileMetric.TROPHY]?.firstOrNull()?.toDomain(),
            ranked = distributionsByMetric[PlayerPercentileMetric.RANKED]?.firstOrNull()?.toDomain(),
            brawlerTrophies =
                distributionsByMetric[PlayerPercentileMetric.BRAWLER_TROPHY]
                    .orEmpty()
                    .associate { it.brawlerBrawlStarsId to it.toDomain() },
        )
    }

    private fun PlayerPercentileDistributionEntity.toDomain() =
        PlayerPercentileDistribution(
            denominator = denominator,
            sampleCount = sampleCount ?: denominator, // null 은 열이 생기기 전의 세대다
            counts = counts,
        )
}
