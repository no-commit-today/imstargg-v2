package com.imstargg.api.renewal.implement

import com.imstargg.api.brawlstars.application.BrawlStarsApiMaintenanceService
import com.imstargg.api.brawlstars.application.ClubService
import com.imstargg.api.brawlstars.application.PlayerService
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import org.springframework.stereotype.Component

/**
 * 갱신 접수가 brawlstars 에 묻는 창구. 삭제 여부와 공식 API 점검을 brawlstars 의 Service 로 묻는다.
 */
@Component
class BrawlStarsRequester(
    private val playerService: PlayerService,
    private val clubService: ClubService,
    private val brawlStarsApiMaintenanceService: BrawlStarsApiMaintenanceService,
) {
    fun isPlayerDeleted(tag: BrawlStarsTag): Boolean = playerService.isDeleted(tag)

    fun isClubDeleted(tag: BrawlStarsTag): Boolean = clubService.isDeleted(tag)

    fun isUnderMaintenance(): Boolean = brawlStarsApiMaintenanceService.isUnderMaintenance()
}
