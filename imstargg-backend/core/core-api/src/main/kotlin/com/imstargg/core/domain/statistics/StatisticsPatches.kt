package com.imstargg.core.domain.statistics

import com.imstargg.core.enums.StatsType
import java.time.LocalDate

/** 선택할 수 있는 패치 전부. 최신순이다. */
data class StatisticsPatches(
    val patches: List<StatisticsPatch>,
) {
    /** 화면에 보여 주는 최근 패치. 목록 밖의 패치도 [find] 로는 찾는다. */
    fun recent(): List<StatisticsPatch> = patches.take(RECENT_COUNT)

    fun find(patchDate: LocalDate): StatisticsPatch? = patches.firstOrNull { it.patchDate == patchDate }

    companion object {
        const val RECENT_COUNT = 3

        /**
         * 다섯 통계 유형 모두의 체크포인트에 최근 전투 일시가 있는 패치만 선택할 수 있다.
         * 한 유형이라도 비어 있으면 통계 다섯 개의 기준이 맞지 않으므로 뺀다.
         * 지워진 패치의 체크포인트는 무시한다.
         */
        fun create(
            patchDates: Map<Long, LocalDate>,
            checkpoints: List<StatisticsPatchCheckpoint>,
        ): StatisticsPatches {
            val checkpointsByPatchId = checkpoints.groupBy { it.patchId }
            val patches =
                patchDates.mapNotNull { (patchId, patchDate) ->
                    val rows = checkpointsByPatchId[patchId] ?: return@mapNotNull null
                    val lastBattleAtByType =
                        rows
                            .filter { it.lastBattleAt != null }
                            .associate { it.statsType to it.lastBattleAt!! }
                    if (!lastBattleAtByType.keys.containsAll(StatsType.entries)) return@mapNotNull null
                    StatisticsPatch(
                        id = patchId,
                        patchDate = patchDate,
                        lastBattleAt = lastBattleAtByType.values.min(),
                    )
                }
            return StatisticsPatches(patches.sortedByDescending { it.patchDate })
        }
    }
}
