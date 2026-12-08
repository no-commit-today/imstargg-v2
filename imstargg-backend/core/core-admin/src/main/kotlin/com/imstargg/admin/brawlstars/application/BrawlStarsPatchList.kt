package com.imstargg.admin.brawlstars.application

import com.imstargg.infrastructure.db.core.brawlstars.patch.BrawlStarsPatchEntity
import java.time.LocalDate

data class BrawlStarsPatchList(
    val today: LocalDate,
    val earliestRegistrableDate: LocalDate,
    val patches: List<BrawlStarsPatchEntity>,
)
