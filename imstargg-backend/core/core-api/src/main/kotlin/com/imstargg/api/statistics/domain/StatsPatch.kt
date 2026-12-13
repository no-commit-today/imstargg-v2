package com.imstargg.api.statistics.domain

import java.time.Instant
import java.time.LocalDate

/**
 * 통계를 볼 수 있는 패치.
 *
 * @property lastBattleAt 필수 다섯 유형([StatsPatches.REQUIRED_STATS_TYPES])이 반영한 최근 전투 일시 중 가장 이른 값
 */
data class StatsPatch(
    val id: Long,
    val patchDate: LocalDate,
    val lastBattleAt: Instant,
)
