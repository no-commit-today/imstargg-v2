package com.imstargg.admin.brawlstars.controller

import com.imstargg.admin.brawlstars.application.DashboardService
import com.imstargg.admin.brawlstars.controller.response.DashboardSummaryResponse
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController

@RestController
class DashboardController(
    private val dashboardService: DashboardService,
) {
    @GetMapping("/dashboard/summary")
    fun getSummary(): ResponseEntity<DashboardSummaryResponse> = ResponseEntity.ok(dashboardService.getSummary())
}
