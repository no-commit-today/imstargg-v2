package com.imstargg.core.api.controller.v1.response

import com.imstargg.core.enums.RankedSeason
import java.time.Instant

data class RankedSeasonResponse(
    val id: Int,
    val startAt: Instant,
    val endAt: Instant,
) {
    companion object {
        fun of(season: RankedSeason.V2) =
            RankedSeasonResponse(
                id = season.id,
                startAt = season.startAt.toInstant(),
                endAt = season.endAt.toInstant(),
            )
    }
}
