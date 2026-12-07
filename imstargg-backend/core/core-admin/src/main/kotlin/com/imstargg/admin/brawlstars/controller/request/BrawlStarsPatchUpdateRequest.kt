package com.imstargg.admin.brawlstars.controller.request

import java.time.LocalDate

data class BrawlStarsPatchUpdateRequest(
    val patchDate: LocalDate,
    val memo: String? = null,
)
