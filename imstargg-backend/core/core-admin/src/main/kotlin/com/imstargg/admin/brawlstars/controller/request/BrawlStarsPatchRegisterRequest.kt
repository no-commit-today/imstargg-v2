package com.imstargg.admin.brawlstars.controller.request

import java.time.LocalDate

data class BrawlStarsPatchRegisterRequest(
    val patchDate: LocalDate,
    val memo: String? = null,
)
