package com.imstargg.admin.brawlstars.controller.request

import java.time.Instant

data class MaintenanceRegisterRequest(
    val startTime: Instant,
    val endTime: Instant,
)
