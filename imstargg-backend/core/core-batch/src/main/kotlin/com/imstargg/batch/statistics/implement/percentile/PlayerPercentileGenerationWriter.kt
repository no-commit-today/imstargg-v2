package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileDistribution
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileGenerationDraft
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.core.enums.PlayerPercentileMetric
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileDistributionEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileGenerationEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileRankedSeasonEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileDistributionJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileGenerationJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileRankedSeasonJpaRepository
import org.springframework.stereotype.Component

/**
 * 세대의 초안을 한 세대로 쓰고 남길 수를 넘은 세대를 지운다(`docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.5 의 분포와 세대).
 *
 * 세대 줄, 시즌 기록, 분포 줄을 쓰고 앞 세대를 지우는 일을 [JpaBatchTransactionRunner] 의 트랜잭션 하나에서 한다.
 * 읽는 쪽이 반쯤 쓰인 세대를 보지 않고, 어디서 실패해도 아무것도 남지 않는다.
 */
@Component
class PlayerPercentileGenerationWriter(
    private val generationRepository: PlayerPercentileGenerationJpaRepository,
    private val distributionRepository: PlayerPercentileDistributionJpaRepository,
    private val rankedSeasonRepository: PlayerPercentileRankedSeasonJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
    private val properties: PlayerPercentileProperties,
) {
    /**
     * 세대 번호를 돌려준다. 겹친 실행에서 옛 기준 시각의 세대가 늦게 나면, 남길 차례에 들지 못해 방금 쓴 세대가 곧바로 지워질 수 있다.
     *
     * 이 실행이 현재 시즌을 처음 봤으면 시즌 기록에 그 시즌의 처음 보인 때를 초안 그대로(모름이면 null) 넣는다.
     * 경쟁전 분포는 표본의 계정 수가 하한에 못 미쳐도 그대로 쓴다. 값을 내지 않는 것은 읽는 쪽이 정한다.
     */
    fun write(draft: PlayerPercentileGenerationDraft): Long =
        transactionRunner.run { entityManager, _ ->
            val generationId = checkNotNull(generationRepository.save(generationOf(draft)).id)
            draft.rankedWindow?.takeIf { it.firstSeen }?.let { rankedWindow ->
                rankedSeasonRepository.save(
                    PlayerPercentileRankedSeasonEntity(
                        rankedSeasonId = rankedWindow.rankedSeasonId,
                        firstSeenAt = rankedWindow.firstSeenAt,
                    ),
                )
            }
            distributionRepository.saveAll(distributionsOf(generationId = generationId, draft = draft))
            // 방금 쓴 분포 묶음을 영속성 컨텍스트에서 내린다
            entityManager.flush()
            entityManager.clear()
            deleteGenerationsNotKept()
            generationId
        }

    private fun generationOf(draft: PlayerPercentileGenerationDraft) =
        PlayerPercentileGenerationEntity(
            referenceAt = draft.referenceAt,
            trophyWindowHours = draft.trophyWindowHours,
            rankedSeasonId = draft.rankedWindow?.rankedSeasonId,
            rankedWindowHours = draft.rankedWindow?.windowHours,
        )

    /** 총 트로피 한 줄, 경쟁전 0~1줄, 브롤러마다 한 줄. 브롤러 지표가 아니면 브롤러 ID 는 0 이다. */
    private fun distributionsOf(
        generationId: Long,
        draft: PlayerPercentileGenerationDraft,
    ): List<PlayerPercentileDistributionEntity> =
        buildList {
            add(
                distributionOf(
                    generationId = generationId,
                    metric = PlayerPercentileMetric.TROPHY,
                    brawlerBrawlStarsId = NO_BRAWLER_ID,
                    distribution = draft.trophy,
                ),
            )
            draft.ranked?.let {
                add(
                    distributionOf(
                        generationId = generationId,
                        metric = PlayerPercentileMetric.RANKED,
                        brawlerBrawlStarsId = NO_BRAWLER_ID,
                        distribution = it,
                    ),
                )
            }
            draft.brawlerTrophies.forEach { (brawlerBrawlStarsId, distribution) ->
                add(
                    distributionOf(
                        generationId = generationId,
                        metric = PlayerPercentileMetric.BRAWLER_TROPHY,
                        brawlerBrawlStarsId = brawlerBrawlStarsId,
                        distribution = distribution,
                    ),
                )
            }
        }

    private fun distributionOf(
        generationId: Long,
        metric: PlayerPercentileMetric,
        brawlerBrawlStarsId: Long,
        distribution: PlayerPercentileDistribution,
    ) = PlayerPercentileDistributionEntity(
        generationId = generationId,
        metric = metric,
        brawlerBrawlStarsId = brawlerBrawlStarsId,
        denominator = distribution.denominator,
        sampleCount = distribution.denominator,
        counts = distribution.countsByValue,
    )

    /**
     * 세대를 기준 시각이 늦은 차례(같으면 번호가 큰 차례)로 남길 수만큼 남기고, 나머지 세대와 그 분포 줄을 지운다.
     * 분포 줄은 ID 만 읽어 지운다. 묶음을 메모리에 올리지 않는다.
     */
    private fun deleteGenerationsNotKept() {
        val deletedGenerationIds =
            generationRepository
                .findAllByOrderByReferenceAtDescIdDesc()
                .drop(properties.keepGenerations)
                .map { checkNotNull(it.id) }
        if (deletedGenerationIds.isEmpty()) return
        val deletedDistributionIds = distributionRepository.findAllByGenerationIdIn(deletedGenerationIds).map { it.id }
        distributionRepository.deleteAllByIdInBatch(deletedDistributionIds)
        generationRepository.deleteAllByIdInBatch(deletedGenerationIds)
    }

    companion object {
        private const val NO_BRAWLER_ID = 0L
    }
}
