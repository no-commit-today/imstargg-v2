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
    fun getSummary(): ResponseEntity<DashboardSummaryResponse> {
        val summary = dashboardService.getSummary()
        return ResponseEntity.ok(
            DashboardSummaryResponse(
                brawlerTotal = summary.brawlerTotal,
                brawlerWithName = summary.brawlerWithName,
                brawlerWithImage = summary.brawlerWithImage,
                gearTotal = summary.gearTotal,
                gearWithName = summary.gearWithName,
                gearWithImage = summary.gearWithImage,
                eventModeTotal = summary.eventModeTotal,
                eventModeWithName = summary.eventModeWithName,
                eventModeWithIcon = summary.eventModeWithIcon,
                eventMapTotal = summary.eventMapTotal,
                eventMapWithName = summary.eventMapWithName,
                playerIconTotal = summary.playerIconTotal,
                playerIconWithImage = summary.playerIconWithImage,
                clubBadgeTotal = summary.clubBadgeTotal,
                clubBadgeWithImage = summary.clubBadgeWithImage,
            ),
        )
    }
}
