package com.imstargg.api.statistics.domain

import com.imstargg.core.enums.StatsType
import java.time.LocalDate

/** 선택할 수 있는 패치 전부. 최신순이다. */
data class StatsPatches(
    val patches: List<StatsPatch>,
) {
    /** 화면에 보여 주는 최근 패치. 목록 밖의 패치도 [find] 로는 찾는다. */
    fun recent(): List<StatsPatch> = patches.take(RECENT_COUNT)

    fun find(patchDate: LocalDate): StatsPatch? = patches.firstOrNull { it.patchDate == patchDate }

    companion object {
        const val RECENT_COUNT = 3

        /** 패치를 선택하는 데 쓰는 통계 유형. 새 유형이 생겨도 저절로 들어오지 않도록 이름으로 적는다. */
        val REQUIRED_STATS_TYPES: Set<StatsType> =
            setOf(
                StatsType.BRAWLER_BATTLE_RESULT,
                StatsType.BRAWLER_BATTLE_RANK,
                StatsType.BRAWLER_ENEMY_BATTLE_RESULT,
                StatsType.BRAWLER_PAIR_BATTLE_RESULT,
                StatsType.BRAWLER_TRIO_BATTLE_RESULT,
            )

        /**
         * 필수 다섯 유형([REQUIRED_STATS_TYPES]) 모두의 체크포인트에 최근 전투 일시가 있는 패치만 선택할 수 있다.
         * 한 유형이라도 비어 있으면 통계 다섯 개의 기준이 맞지 않으므로 뺀다.
         * 다른 유형의 체크포인트는 선택에도 최근 전투 일시에도 넣지 않는다.
         * 지워진 패치의 체크포인트는 무시한다.
         */
        fun create(
            patchDates: Map<Long, LocalDate>,
            checkpoints: List<StatsPatchCheckpoint>,
        ): StatsPatches {
            val checkpointsByPatchId =
                checkpoints
                    .filter { it.statsType in REQUIRED_STATS_TYPES }
                    .groupBy { it.patchId }
            val patches =
                patchDates.mapNotNull { (patchId, patchDate) ->
                    val rows = checkpointsByPatchId[patchId] ?: return@mapNotNull null
                    val lastBattleAtByType =
                        rows
                            .mapNotNull { row -> row.lastBattleAt?.let { row.statsType to it } }
                            .toMap()
                    if (!lastBattleAtByType.keys.containsAll(REQUIRED_STATS_TYPES)) return@mapNotNull null
                    StatsPatch(
                        id = patchId,
                        patchDate = patchDate,
                        lastBattleAt = lastBattleAtByType.values.min(),
                    )
                }
            return StatsPatches(patches.sortedByDescending { it.patchDate })
        }
    }
}
