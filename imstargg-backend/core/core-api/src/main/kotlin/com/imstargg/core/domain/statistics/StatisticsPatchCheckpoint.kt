package com.imstargg.core.domain.statistics

import com.imstargg.core.enums.StatsType
import java.time.Instant

/** 한 패치의 한 통계 유형이 반영한 가장 최근 전투 일시. 반영된 전투가 없으면 비어 있다. */
data class StatisticsPatchCheckpoint(
    val patchId: Long,
    val statsType: StatsType,
    val lastBattleAt: Instant?,
)
