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
}
