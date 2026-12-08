package com.imstargg.worker.renewal.implement

import com.imstargg.worker.brawlstars.application.club.ClubSyncService
import com.imstargg.worker.brawlstars.application.collection.CollectionBattleService
import com.imstargg.worker.brawlstars.application.maintenance.BrawlStarsApiMaintenanceService
import com.imstargg.worker.brawlstars.application.player.PlayerSyncService
import com.imstargg.worker.brawlstars.domain.Battle
import com.imstargg.worker.brawlstars.domain.ClubSyncResult
import com.imstargg.worker.brawlstars.domain.PlayerSyncResult
import org.springframework.stereotype.Component

/**
 * 갱신 실행이 brawlstars 에 맡기는 창구. 공식 API 점검 확인, 플레이어·클럽 동기화, 새 전투의 수집 제출을
 * brawlstars 의 Service 로 부른다.
 */
@Component
class BrawlStarsRequester(
    private val brawlStarsApiMaintenanceService: BrawlStarsApiMaintenanceService,
    private val playerSyncService: PlayerSyncService,
    private val clubSyncService: ClubSyncService,
    private val collectionBattleService: CollectionBattleService,
) {
    fun isUnderMaintenance(): Boolean = brawlStarsApiMaintenanceService.isUnderMaintenance()

    fun syncPlayer(tag: String): PlayerSyncResult = playerSyncService.sync(tag)

    fun syncClub(tag: String): ClubSyncResult = clubSyncService.sync(tag)

    fun submitCollection(battles: List<Battle>) {
        collectionBattleService.submit(battles)
    }
}
