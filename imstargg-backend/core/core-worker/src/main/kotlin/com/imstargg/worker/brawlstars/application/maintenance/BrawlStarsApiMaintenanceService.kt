package com.imstargg.worker.brawlstars.application.maintenance

import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceChecker
import org.springframework.stereotype.Service

@Service
class BrawlStarsApiMaintenanceService(
    private val brawlStarsApiMaintenanceChecker: BrawlStarsApiMaintenanceChecker,
) {
    fun isUnderMaintenance(): Boolean = brawlStarsApiMaintenanceChecker.isUnderMaintenance()
}
