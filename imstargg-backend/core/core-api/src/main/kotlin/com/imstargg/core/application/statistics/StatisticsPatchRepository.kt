package com.imstargg.core.application.statistics

import com.imstargg.core.domain.statistics.StatisticsPatchCheckpoint
import com.imstargg.core.domain.statistics.StatisticsPatches
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
class StatisticsPatchRepository(
    private val brawlStarsPatchJpaRepository: BrawlStarsPatchJpaRepository,
    private val statsCheckpointJpaRepository: StatsCheckpointJpaRepository,
) {
    /** 패치와 체크포인트 줄 전부(통계 유형 5 × 패치 수)를 읽어 선택 규칙은 도메인에 맡긴다. */
    @Transactional(readOnly = true)
    fun findStatisticsPatches(): StatisticsPatches {
        val patchDates =
            brawlStarsPatchJpaRepository
                .findAllByOrderByPatchDateDesc()
                .associate { it.id!! to it.patchDate }
        val checkpoints =
            statsCheckpointJpaRepository.findAll().map {
                StatisticsPatchCheckpoint(
                    patchId = it.brawlStarsPatchId,
                    statsType = it.statsType,
                    lastBattleAt = it.lastBattleAt,
                )
            }
        return StatisticsPatches.create(patchDates, checkpoints)
    }
}
