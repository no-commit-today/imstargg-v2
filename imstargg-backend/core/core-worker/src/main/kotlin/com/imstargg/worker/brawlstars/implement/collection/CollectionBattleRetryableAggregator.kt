package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.worker.brawlstars.domain.Battle
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.dao.TransientDataAccessException
import org.springframework.resilience.annotation.Retryable
import org.springframework.stereotype.Component

/**
 * 통계 집계 재시도 경계. select-then-insert 레이스(유니크 충돌)와 일시적 DB 오류(락 타임아웃·순단
 * 등)를 짧은 재시도로 흡수한다.
 *
 * 재시도 소진 후의 예외는 호출측이 처리한다 — 비동기 renewal 경로는 @Async 스레드에서
 * AsyncExceptionHandler 가 로그만 남기고, 축적 스케줄러 경로는 per-player catch. 둘 다 허용된 드문
 * 유실이며, 대상 플레이어가 stats_player 에 통계 대상으로 표시돼 있으면 축적 스케줄러가 7일 내 재수집할 수 있다.
 */
@Component
class CollectionBattleRetryableAggregator(
    private val collectionBattleAggregateApplier: CollectionBattleAggregateApplier,
) {
    /** 새로 넣은 헤더 수와 수집 필터의 수를 돌려준다([CollectionBattleAggregateApplier.apply]). 재시도하면 마지막 시도의 수다. */
    @Retryable(
        includes = [DataIntegrityViolationException::class, TransientDataAccessException::class],
        maxRetries = 2,
        delay = 100,
    )
    fun aggregate(battles: List<Battle>): CollectionBattleAggregateResult = collectionBattleAggregateApplier.apply(battles)
}
