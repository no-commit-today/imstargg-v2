package com.imstargg.worker.brawlstars.application.collection

import com.imstargg.worker.brawlstars.domain.Battle
import com.imstargg.worker.brawlstars.implement.collection.CollectionBattleAggregator
import org.springframework.stereotype.Service

@Service
class CollectionBattleService(
    private val collectionBattleAggregator: CollectionBattleAggregator,
) {
    /**
     * 전투의 수집을 맡긴다. 집계는 비동기로 돌아 집계 안의 예외는 비동기 스레드에서 로그만 남는다.
     * 제출 자체의 실패(작업 큐 포화, 종료 중 거부 등)는 부른 쪽으로 그대로 올라간다.
     */
    fun submit(battles: List<Battle>) {
        collectionBattleAggregator.asyncAggregate(battles)
    }
}
