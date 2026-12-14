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
    /**
     * 패치와 필수 유형의 체크포인트 줄(필수 유형 5 × 패치 수)을 읽어 선택 규칙은 도메인에 맡긴다.
     * 줄을 전부 읽으면 이 앱이 모르는 유형 값이 든 줄에서 읽기가 실패하므로 필수 유형만 읽는다.
     */
    @Transactional(readOnly = true)
    fun findStatsPatches(): StatsPatches {
        val patchDates =
            brawlStarsPatchJpaRepository
                .findAllByOrderByPatchDateDesc()
                .associate { it.id!! to it.patchDate }
        val checkpoints =
            statsCheckpointJpaRepository.findAllByStatsTypeIn(StatsPatches.REQUIRED_STATS_TYPES).map {
                StatsPatchCheckpoint(
                    patchId = it.brawlStarsPatchId,
                    statsType = it.statsType,
                    lastBattleAt = it.lastBattleAt,
                )
            }
        return StatsPatches.create(patchDates, checkpoints)
    }
}
