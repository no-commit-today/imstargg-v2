package com.imstargg.api.statistics.controller.response

import com.imstargg.api.statistics.domain.StatisticsPatch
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
