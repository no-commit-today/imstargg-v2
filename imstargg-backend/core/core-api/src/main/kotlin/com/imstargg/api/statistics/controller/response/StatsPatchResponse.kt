package com.imstargg.api.statistics.controller.response

import com.imstargg.api.statistics.domain.StatsPatch
import java.time.Instant
import java.time.LocalDate

data class StatsPatchResponse(
    val patchDate: LocalDate,
    val lastBattleAt: Instant,
) {
    companion object {
        fun of(patch: StatsPatch) =
            StatsPatchResponse(
                patchDate = patch.patchDate,
                lastBattleAt = patch.lastBattleAt,
            )
    }
}
