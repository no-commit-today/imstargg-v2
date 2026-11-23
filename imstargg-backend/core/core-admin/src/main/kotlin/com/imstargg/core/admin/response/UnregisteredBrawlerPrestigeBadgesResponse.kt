package com.imstargg.core.admin.response

data class UnregisteredBrawlerPrestigeBadgesResponse(
    val targetCount: Int,
    val registeredCount: Int,
    val missing: List<BrawlerPrestigeBadgeKey>,
)
