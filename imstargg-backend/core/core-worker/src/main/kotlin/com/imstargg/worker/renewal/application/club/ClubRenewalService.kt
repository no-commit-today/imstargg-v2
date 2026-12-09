package com.imstargg.worker.renewal.application.club

import com.imstargg.core.enums.RenewalStatus
import com.imstargg.core.enums.RenewalType
import com.imstargg.worker.brawlstars.domain.ClubSyncResult
import com.imstargg.worker.renewal.implement.BrawlStarsRequester
import com.imstargg.worker.renewal.implement.RenewalExecutor
import org.springframework.stereotype.Service

@Service
class ClubRenewalService(
    private val renewalExecutor: RenewalExecutor,
    private val brawlStarsRequester: BrawlStarsRequester,
) {
    fun renew(brawlStarsTag: String) {
        renewalExecutor.execute(brawlStarsTag, RenewalType.CLUB) {
            when (brawlStarsRequester.syncClub(brawlStarsTag)) {
                ClubSyncResult.Synced -> RenewalStatus.COMPLETED
                ClubSyncResult.NotFound -> RenewalStatus.NOT_FOUND
                ClubSyncResult.UnderMaintenance -> RenewalStatus.FAILED
            }
        }
    }
}
