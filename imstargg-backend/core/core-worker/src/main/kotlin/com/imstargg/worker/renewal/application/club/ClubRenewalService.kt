package com.imstargg.worker.renewal.application.club

import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.core.enums.RenewalStatus
import com.imstargg.core.enums.RenewalType
import com.imstargg.infrastructure.db.core.renewal.RenewalEntity
import com.imstargg.worker.brawlstars.implement.club.ClubDeactivator
import com.imstargg.worker.brawlstars.implement.club.ClubUpdater
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceAutoRegistrar
import com.imstargg.worker.brawlstars.implement.maintenance.BrawlStarsApiMaintenanceChecker
import com.imstargg.worker.renewal.implement.RenewalFinder
import com.imstargg.worker.renewal.implement.RenewalProcessor
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.orm.ObjectOptimisticLockingFailureException
import org.springframework.stereotype.Service
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.HttpServerErrorException

private val log = KotlinLogging.logger {}

@Service
class ClubRenewalService(
    private val brawlStarsClient: BrawlStarsClient,
    private val renewalFinder: RenewalFinder,
    private val renewalProcessor: RenewalProcessor,
    private val clubUpdater: ClubUpdater,
    private val clubDeactivator: ClubDeactivator,
    private val brawlStarsApiMaintenanceChecker: BrawlStarsApiMaintenanceChecker,
    private val brawlStarsApiMaintenanceAutoRegistrar: BrawlStarsApiMaintenanceAutoRegistrar,
) {
    fun renew(brawlStarsTag: String) {
        var renewal = renewalFinder.findByTag(brawlStarsTag, RenewalType.CLUB)

        if (renewal.status != RenewalStatus.PENDING) {
            log.info { "[클럽 갱신] 이미 처리됨 tag=$brawlStarsTag, status=${renewal.status}" }
            return
        }

        if (brawlStarsApiMaintenanceChecker.isUnderMaintenance()) {
            updateRenewalStatus(renewal) { renewalProcessor.fail(it) }
            log.info { "[클럽 갱신] API 점검 중 tag=$brawlStarsTag" }
            return
        }

        try {
            renewal = renewalProcessor.executing(renewal)
        } catch (ex: ObjectOptimisticLockingFailureException) {
            log.warn(ex) { "[클럽 갱신] 중복 처리 감지 tag=$brawlStarsTag" }
            return
        }

        try {
            val clubResponse = brawlStarsClient.getClub(brawlStarsTag)
            clubUpdater.update(clubResponse)
            updateRenewalStatus(renewal) { renewalProcessor.complete(it) }
        } catch (ex: HttpClientErrorException.NotFound) {
            updateRenewalStatus(renewal) {
                renewalProcessor.notFound(it) { clubDeactivator.deactivate(brawlStarsTag) }
            }
        } catch (ex: HttpServerErrorException.ServiceUnavailable) {
            log.warn(ex) { "[클럽 갱신] ServiceUnavailable tag=$brawlStarsTag" }
            brawlStarsApiMaintenanceAutoRegistrar.register()
            updateRenewalStatus(renewal) { renewalProcessor.fail(it) }
        } catch (ex: Exception) {
            log.error(ex) { "[클럽 갱신] 실패 tag=$brawlStarsTag" }
            updateRenewalStatus(renewal) { renewalProcessor.fail(it) }
        }
    }

    private fun updateRenewalStatus(
        renewal: RenewalEntity,
        action: (RenewalEntity) -> Unit,
    ): Boolean =
        try {
            action(renewal)
            true
        } catch (ex: ObjectOptimisticLockingFailureException) {
            log.warn(ex) { "[클럽 갱신] 갱신 상태 업데이트 중 버전 충돌 tag=${renewal.brawlStarsTag}" }
            false
        }
}
