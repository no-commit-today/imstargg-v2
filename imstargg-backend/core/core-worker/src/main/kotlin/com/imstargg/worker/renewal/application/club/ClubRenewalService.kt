package com.imstargg.worker.renewal.application.club

import com.imstargg.core.enums.RenewalStatus
import com.imstargg.core.enums.RenewalType
import com.imstargg.infrastructure.db.core.renewal.RenewalEntity
import com.imstargg.worker.brawlstars.domain.ClubSyncResult
import com.imstargg.worker.renewal.implement.BrawlStarsRequester
import com.imstargg.worker.renewal.implement.RenewalFinder
import com.imstargg.worker.renewal.implement.RenewalProcessor
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.orm.ObjectOptimisticLockingFailureException
import org.springframework.stereotype.Service

private val log = KotlinLogging.logger {}

@Service
class ClubRenewalService(
    private val renewalFinder: RenewalFinder,
    private val renewalProcessor: RenewalProcessor,
    private val brawlStarsRequester: BrawlStarsRequester,
) {
    fun renew(brawlStarsTag: String) {
        var renewal = renewalFinder.findByTag(brawlStarsTag, RenewalType.CLUB)

        if (renewal.status != RenewalStatus.PENDING) {
            log.info { "[클럽 갱신] 이미 처리됨 tag=$brawlStarsTag, status=${renewal.status}" }
            return
        }

        if (brawlStarsRequester.isUnderMaintenance()) {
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
            when (brawlStarsRequester.syncClub(brawlStarsTag)) {
                ClubSyncResult.Synced -> updateRenewalStatus(renewal) { renewalProcessor.complete(it) }
                ClubSyncResult.NotFound -> updateRenewalStatus(renewal) { renewalProcessor.notFound(it) }
                ClubSyncResult.UnderMaintenance -> updateRenewalStatus(renewal) { renewalProcessor.fail(it) }
            }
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
