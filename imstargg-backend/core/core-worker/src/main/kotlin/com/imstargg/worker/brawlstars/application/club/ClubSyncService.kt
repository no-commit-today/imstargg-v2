package com.imstargg.worker.brawlstars.application.club

import com.imstargg.worker.brawlstars.domain.ClubSyncResult
import com.imstargg.worker.brawlstars.implement.club.ClubDeactivator
import com.imstargg.worker.brawlstars.implement.club.ClubSyncer
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceAutoRegistrar
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Service
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException

private val log = KotlinLogging.logger {}

@Service
class ClubSyncService(
    private val clubSyncer: ClubSyncer,
    private val clubDeactivator: ClubDeactivator,
    private val brawlStarsApiMaintenanceAutoRegistrar: BrawlStarsApiMaintenanceAutoRegistrar,
) {
    /**
     * 클럽을 공식 API 와 맞춘다. 클럽이 404 면 삭제로 표시하고, 503 이면 점검을 자동으로 등록한다.
     * 그 밖의 예외는 그대로 올린다. 삭제 표시는 부르는 쪽의 트랜잭션과 따로 커밋된다.
     */
    fun sync(tag: String): ClubSyncResult =
        try {
            clubSyncer.sync(tag)
            ClubSyncResult.Synced
        } catch (ex: HttpClientErrorException.NotFound) {
            clubDeactivator.deactivate(tag)
            ClubSyncResult.NotFound
        } catch (ex: HttpServerErrorException.ServiceUnavailable) {
            log.warn(ex) { "[클럽 갱신] ServiceUnavailable tag=$tag" }
            brawlStarsApiMaintenanceAutoRegistrar.register()
            ClubSyncResult.UnderMaintenance
        }
}
