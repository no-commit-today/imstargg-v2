package com.imstargg.admin.brawlstars.controller.response

import java.time.LocalDate

data class BrawlStarsPatchListResponse(
    val today: LocalDate,
    val earliestRegistrableDate: LocalDate,
    val patches: List<BrawlStarsPatchResponse>,
)
