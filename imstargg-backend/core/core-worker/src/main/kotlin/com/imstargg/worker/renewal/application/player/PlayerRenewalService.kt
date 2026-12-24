package com.imstargg.worker.renewal.application.player

import com.imstargg.core.enums.RenewalStatus
import com.imstargg.core.enums.RenewalType
import com.imstargg.worker.brawlstars.domain.Battle
import com.imstargg.worker.brawlstars.domain.PlayerSyncResult
import com.imstargg.worker.renewal.implement.BrawlStarsRequester
import com.imstargg.worker.renewal.implement.RenewalExecutor
import com.imstargg.worker.renewal.implement.StatsRequester
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Service

private val log = KotlinLogging.logger {}

@Service
class PlayerRenewalService(
    private val renewalExecutor: RenewalExecutor,
    private val brawlStarsRequester: BrawlStarsRequester,
    private val statsRequester: StatsRequester,
) {
    fun renew(brawlStarsTag: String) {
        var newBattles = emptyList<Battle>()
        renewalExecutor.execute(
            brawlStarsTag = brawlStarsTag,
            type = RenewalType.PLAYER,
            onCompleted = { submitCollection(brawlStarsTag, newBattles) },
        ) {
            when (val result = brawlStarsRequester.syncPlayer(brawlStarsTag)) {
                is PlayerSyncResult.Synced -> {
                    newBattles = result.newBattles
                    newBattles.firstOrNull()?.let { evictPlayerBrawlerStats(it.playerBrawlStarsTag) }
                    RenewalStatus.COMPLETED
                }
                PlayerSyncResult.NotFound -> RenewalStatus.NOT_FOUND
                PlayerSyncResult.UnderMaintenance -> RenewalStatus.FAILED
            }
        }
    }

    /**
     * 새 전투가 있으면 그 주인(공식 API 응답의 태그)의 통계 캐시를 완료 전이 전에 지운다. 전투는 동기화가 돌아올 때 이미
     * 커밋돼 있어, 동시 조회가 새 전투가 빠진 상태로 캐시를 다시 채우지 않는다. 캐시 삭제는 완료 전이의 성공과
     * 묶지 않는다(완료 전이가 버전 충돌로 실패해도 전투는 이미 저장돼 있다). 새 전투의 수집은 완료 전이가 성공한
     * 뒤에 맡긴다.
     *
     * 캐시 삭제는 맡긴 일이라 실패해도 갱신 상태를 바꾸지 않는다. 그 플레이어의 통계 캐시는 TTL 까지 낡을 수 있다.
     */
    private fun evictPlayerBrawlerStats(brawlStarsTag: String) {
        try {
            statsRequester.evictPlayerBrawlerStats(brawlStarsTag)
        } catch (ex: Exception) {
            log.warn(ex) { "[플레이어 갱신] 통계 캐시 삭제 실패 (renewal 은 계속 진행) tag=$brawlStarsTag" }
        }
    }

    /**
     * 통계 집계는 renewal COMPLETED 확정 이후의 부가 작업이며 비동기로 처리한다. 집계 로직 내부
     * 예외는 @Async 스레드에서 AsyncExceptionHandler 가 잡아 로그만 남긴다(허용된 드문 유실 —
     * 대상 플레이어가 stats_player 에 통계 대상으로 표시돼 있으면 축적 스케줄러가 7일 내 재수집 가능).
     *
     * 다만 태스크 제출 자체의 실패(executor 큐 포화 시 TaskRejectedException, 종료 중 거부 등)는
     * 호출 스레드로 동기 전파되므로 여기서 격리한다 — 격리하지 않으면 이미 COMPLETED 인 갱신의 메시지 처리가
     * 실패로 끝나 SQS 재전달로 번진다.
     */
    private fun submitCollection(
        brawlStarsTag: String,
        battles: List<Battle>,
    ) {
        try {
            brawlStarsRequester.submitCollection(battles)
        } catch (ex: Exception) {
            log.error(ex) { "[플레이어 갱신] 통계 집계 태스크 제출 실패 (renewal 은 COMPLETED 유지) tag=$brawlStarsTag" }
        }
    }
}
