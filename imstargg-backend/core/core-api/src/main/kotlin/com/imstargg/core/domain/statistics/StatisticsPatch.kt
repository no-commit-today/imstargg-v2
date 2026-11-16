package com.imstargg.core.domain.statistics

import java.time.Instant
import java.time.LocalDate

/**
 * 통계를 볼 수 있는 패치.
 *
 * @property lastBattleAt 다섯 통계 유형이 반영한 최근 전투 일시 중 가장 이른 값
 */
data class StatisticsPatch(
    val id: Long,
    val patchDate: LocalDate,
    val lastBattleAt: Instant,
)
