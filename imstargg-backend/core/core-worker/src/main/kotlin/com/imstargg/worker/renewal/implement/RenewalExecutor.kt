package com.imstargg.worker.renewal.implement

import com.imstargg.core.enums.RenewalStatus
import com.imstargg.core.enums.RenewalType
import com.imstargg.infrastructure.db.core.renewal.RenewalEntity
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.orm.ObjectOptimisticLockingFailureException
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

/**
 * 플레이어·클럽 갱신 실행의 뼈대. PENDING 확인 → 점검이면 FAILED → EXECUTING 전이 → 동기화 → 끝 상태 전이의 규칙을
 * 한 곳에 둔다.
 *
 * 동시성: EXECUTING 전이가 버전 충돌이면 다른 실행(SQS 중복 전달)이 맡았으므로 건너뛴다. 끝 상태 전이가 버전 충돌이면
 * 경고만 남기고 둔다(재요청으로 시작된 다른 실행의 몫). 끝 상태 전이가 그 밖의 오류로 실패하면 DB 를 다시 읽어, 그 사이
 * 아무도 바꾸지 않았을 때만 FAILED 로 끝낸다 — EXECUTING 에 남으면 SQS 재전달도 '이미 처리됨'으로 끝나기 때문이다.
 */
@Component
class RenewalExecutor(
    private val renewalFinder: RenewalFinder,
    private val renewalProcessor: RenewalProcessor,
    private val brawlStarsRequester: BrawlStarsRequester,
) {
    /**
     * [sync] 는 공식 API 와 맞추고 끝낼 상태(COMPLETED·NOT_FOUND·FAILED)를 돌려준다. 예외를 던지면 FAILED 로 끝낸다.
     * [onCompleted] 는 COMPLETED 전이가 커밋된 뒤에만 부르며, 그 예외는 부르는 쪽이 격리한다.
     */
    fun execute(
        brawlStarsTag: String,
        type: RenewalType,
        onCompleted: () -> Unit = {},
        sync: () -> RenewalStatus,
    ) {
        val label = logLabel(type)
        val pending = renewalFinder.findByTag(brawlStarsTag, type)

        if (pending.status != RenewalStatus.PENDING) {
            log.info { "[$label] 이미 처리됨 tag=$brawlStarsTag, status=${pending.status}" }
            return
        }

        if (brawlStarsRequester.isUnderMaintenance()) {
            finish(renewal = pending, status = RenewalStatus.FAILED, label = label)
            log.info { "[$label] API 점검 중 tag=$brawlStarsTag" }
            return
        }

        val executing =
            try {
                renewalProcessor.executing(pending)
            } catch (ex: ObjectOptimisticLockingFailureException) {
                log.warn(ex) { "[$label] 중복 처리 감지 tag=$brawlStarsTag" }
                return
            }

        val status =
            try {
                sync().also { require(it in FINISH_STATUSES) { "끝 상태가 아니다 status=$it" } }
            } catch (ex: Exception) {
                log.error(ex) { "[$label] 실패 tag=$brawlStarsTag" }
                RenewalStatus.FAILED
            }

        if (finish(renewal = executing, status = status, label = label) && status == RenewalStatus.COMPLETED) {
            onCompleted()
        }
    }

    /**
     * 끝 상태로 전이하고 커밋됐으면 true. 실패한 전이는 [renewal] 을 메모리에서만 바꿔 둘 수 있어, 그 뒤로는
     * [renewal] 의 상태로 전이하지 않고 [RenewalProcessor.failIfUnchanged] 가 다시 읽어 판단한다.
     */
    private fun finish(
        renewal: RenewalEntity,
        status: RenewalStatus,
        label: String,
    ): Boolean =
        try {
            when (status) {
                RenewalStatus.COMPLETED -> renewalProcessor.complete(renewal)
                RenewalStatus.NOT_FOUND -> renewalProcessor.notFound(renewal)
                else -> renewalProcessor.fail(renewal)
            }
            true
        } catch (ex: ObjectOptimisticLockingFailureException) {
            log.warn(ex) { "[$label] 갱신 상태 업데이트 중 버전 충돌 tag=${renewal.brawlStarsTag}" }
            false
        } catch (ex: Exception) {
            log.error(ex) { "[$label] 갱신 상태 업데이트 실패 — 다시 읽어 판단 tag=${renewal.brawlStarsTag} status=$status" }
            renewalProcessor.failIfUnchanged(renewal)
            false
        }

    private fun logLabel(type: RenewalType): String =
        when (type) {
            RenewalType.PLAYER -> "플레이어 갱신"
            RenewalType.CLUB -> "클럽 갱신"
        }

    companion object {
        private val FINISH_STATUSES = setOf(RenewalStatus.COMPLETED, RenewalStatus.NOT_FOUND, RenewalStatus.FAILED)
    }
}
