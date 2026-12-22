package com.imstargg.infrastructure.db.core.statistics.percentile.repository

import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow
import java.time.Instant

interface PlayerPercentileValueJpaRepositoryCustom {
    /**
     * `(received_at, id)` 순으로 `(receivedAt, collectionPlayerId)` 보다 뒤에 있는 줄을 `limit` 개 읽는다.
     * 엔티티를 영속성 컨텍스트에 올리지 않는다.
     */
    fun findAllRowsAfter(
        receivedAt: Instant,
        collectionPlayerId: Long,
        limit: Long,
    ): List<PlayerPercentileValueRow>

    /**
     * 받은 시각이 `receivedAfter` 보다 뒤이고 `receivedAtOrBefore` 이하인 줄을 층(ID 를 `stratumSize` 로 나눈 몫)마다 센다.
     * 결과(`result`)를 가리지 않는다. 줄이 없는 층은 키가 없다.
     */
    fun countAllByStratum(
        receivedAfter: Instant,
        receivedAtOrBefore: Instant,
        stratumSize: Long,
    ): Map<Long, Long>
}
