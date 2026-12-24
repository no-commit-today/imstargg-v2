package com.imstargg.api.renewal.implement

import com.imstargg.api.brawlstars.application.BrawlStarsApiMaintenanceService
import org.springframework.stereotype.Component

/**
 * 갱신 접수가 brawlstars 에 묻는 창구. 공식 API 점검을 brawlstars 의 Service 로 묻는다.
 */
@Component
class BrawlStarsRequester(
    private val brawlStarsApiMaintenanceService: BrawlStarsApiMaintenanceService,
) {
    fun isUnderMaintenance(): Boolean = brawlStarsApiMaintenanceService.isUnderMaintenance()
}
