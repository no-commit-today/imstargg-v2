package com.imstargg.admin.brawlstars.controller.response

import com.imstargg.infrastructure.db.core.brawlstars.system.BrawlStarsApiMaintenanceEntity
import java.time.Instant

data class MaintenanceResponse(
    val id: Long,
    val startTime: Instant,
    val endTime: Instant,
    val createdAt: Instant?,
) {
    companion object {
        fun of(entity: BrawlStarsApiMaintenanceEntity): MaintenanceResponse =
            MaintenanceResponse(
                id = entity.id!!,
                startTime = entity.startTime,
                endTime = entity.endTime,
                createdAt = entity.createdAt,
            )
    }
}
