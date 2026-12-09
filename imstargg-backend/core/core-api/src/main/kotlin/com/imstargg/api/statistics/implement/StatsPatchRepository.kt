package com.imstargg.api.statistics.implement

import com.imstargg.api.statistics.domain.StatsPatchCheckpoint
import com.imstargg.api.statistics.domain.StatsPatches
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
class StatsPatchRepository(
    private val brawlStarsPatchJpaRepository: BrawlStarsPatchJpaRepository,
    private val statsCheckpointJpaRepository: StatsCheckpointJpaRepository,
) {
    /** 패치와 체크포인트 줄 전부(통계 유형 5 × 패치 수)를 읽어 선택 규칙은 도메인에 맡긴다. */
    @Transactional(readOnly = true)
    fun findStatsPatches(): StatsPatches {
        val patchDates =
            brawlStarsPatchJpaRepository
                .findAllByOrderByPatchDateDesc()
                .associate { it.id!! to it.patchDate }
        val checkpoints =
            statsCheckpointJpaRepository.findAll().map {
                StatsPatchCheckpoint(
                    patchId = it.brawlStarsPatchId,
                    statsType = it.statsType,
                    lastBattleAt = it.lastBattleAt,
                )
            }
        return StatsPatches.create(patchDates, checkpoints)
    }
}
