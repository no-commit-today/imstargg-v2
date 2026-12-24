package com.imstargg.api.renewal.application

import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.renewal.domain.Renewal
import com.imstargg.api.renewal.implement.BrawlStarsRequester
import com.imstargg.api.renewal.implement.RenewalMessageProducer
import com.imstargg.api.renewal.implement.RenewalRepository
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.core.enums.RenewalType
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Service
import java.time.Clock

private val log = KotlinLogging.logger {}

@Service
class RenewalService(
    private val renewalRepository: RenewalRepository,
    private val renewalProducer: RenewalMessageProducer,
    private val brawlStarsRequester: BrawlStarsRequester,
    private val clock: Clock,
) {
    fun getPlayerRenewal(tag: BrawlStarsTag): Renewal =
        renewalRepository.find(tag, RenewalType.PLAYER)
            ?: throw CoreException(ErrorType.NOT_FOUND, "tag=$tag")

    fun getClubRenewal(tag: BrawlStarsTag): Renewal =
        renewalRepository.find(tag, RenewalType.CLUB)
            ?: throw CoreException(ErrorType.NOT_FOUND, "tag=$tag")

    /** 삭제 상태인 플레이어도 받는다. 다시 살아났으면 반영이 상태를 풀고, 정말 없으면 갱신이 '대상 없음'으로 끝난다. */
    fun renewPlayer(tag: BrawlStarsTag): Renewal =
        doRenew(tag, RenewalType.PLAYER) {
            renewalProducer.producePlayerRenewal(tag)
        }

    /** 삭제 상태인 클럽도 받는다([renewPlayer] 와 같다). */
    fun renewClub(tag: BrawlStarsTag): Renewal =
        doRenew(tag, RenewalType.CLUB) {
            renewalProducer.produceClubRenewal(tag)
        }

    private fun doRenew(
        tag: BrawlStarsTag,
        type: RenewalType,
        publishAction: () -> Unit,
    ): Renewal {
        if (brawlStarsRequester.isUnderMaintenance()) {
            throw CoreException(ErrorType.BRAWLSTARS_API_UNDER_MAINTENANCE)
        }

        val now = clock.instant()
        val renewal = renewalRepository.request(tag = tag, type = type, requestedAt = now)

        val pending = renewalRepository.toPending(renewal)

        publishAction()

        log.info { "[갱신 요청] type=$type tag=${tag.value}" }
        return pending
    }
}
