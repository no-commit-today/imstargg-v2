package com.imstargg.admin.brawlstars.controller.response

data class DashboardSummaryResponse(
    val brawlerTotal: Int,
    val brawlerWithName: Int,
    val brawlerWithImage: Int,
    val gearTotal: Int,
    val gearWithName: Int,
    val gearWithImage: Int,
    val eventModeTotal: Int,
    val eventModeWithName: Int,
    val eventModeWithIcon: Int,
    val eventMapTotal: Int,
    val eventMapWithName: Int,
    val playerIconTotal: Int,
    val playerIconWithImage: Int,
    val clubBadgeTotal: Int,
    val clubBadgeWithImage: Int,
)
