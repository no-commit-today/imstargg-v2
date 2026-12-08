package com.imstargg.api.brawlstars.application

import com.imstargg.api.brawlstars.implement.BrawlStarsApiMaintenanceRepository
import org.springframework.stereotype.Service

@Service
class BrawlStarsApiMaintenanceService(
    private val brawlStarsApiMaintenanceRepository: BrawlStarsApiMaintenanceRepository,
) {
    fun isUnderMaintenance(): Boolean = brawlStarsApiMaintenanceRepository.isUnderMaintenance()
}
