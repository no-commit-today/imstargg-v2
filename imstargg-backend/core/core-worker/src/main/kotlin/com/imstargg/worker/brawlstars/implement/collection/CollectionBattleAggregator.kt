package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.worker.brawlstars.domain.Battle
import org.springframework.scheduling.annotation.Async
import org.springframework.stereotype.Component

/**
 * 통계 배틀 집계 진입점. renewal 경로는 비동기(asyncAggregate)로 호출해 SQS 리스너 스레드를 빠르게
 * 반환시키고, 축적 스케줄러는 이미 백그라운드 루프이므로 동기(aggregate)로 호출한다.
 *
 * 재시도는 별도 빈([CollectionBattleRetryableAggregator])에 위임한다 — @Async 와 @Retryable 은 모두
 * 프록시 기반이라 한 클래스 안에 함께 두면 self-invocation 으로 재시도 어드바이스가 적용되지 않는다.
 */
@Component
class CollectionBattleAggregator(
    private val collectionBattleRetryableAggregator: CollectionBattleRetryableAggregator,
) {
    @Async
    fun asyncAggregate(battles: List<Battle>) {
        collectionBattleRetryableAggregator.aggregate(battles)
    }

    /** 새로 넣은 헤더 수와 수집 필터의 수를 돌려준다. 축적 스케줄러가 요약 로그에 센다. */
    fun aggregate(battles: List<Battle>): CollectionBattleAggregateResult = collectionBattleRetryableAggregator.aggregate(battles)
}
