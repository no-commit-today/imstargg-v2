package com.imstargg.core.api.controller.v1.response

import com.imstargg.core.domain.statistics.StatisticsPatch
import java.time.Instant
import java.time.LocalDate

data class StatisticsPatchResponse(
    val patchDate: LocalDate,
    val lastBattleAt: Instant,
) {
    companion object {
        fun of(patch: StatisticsPatch) =
            StatisticsPatchResponse(
                patchDate = patch.patchDate,
                lastBattleAt = patch.lastBattleAt,
            )
    }
}
