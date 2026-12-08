package com.imstargg.admin.brawlstars.domain

import java.time.LocalDate

data class BrawlStarsPatchRegistrationWindow(
    val today: LocalDate,
    val earliestRegistrableDate: LocalDate,
)
