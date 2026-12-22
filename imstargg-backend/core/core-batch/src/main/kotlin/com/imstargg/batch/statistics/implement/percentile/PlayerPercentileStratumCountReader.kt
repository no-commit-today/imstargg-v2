package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileStratum
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileValueJpaRepository
import org.springframework.stereotype.Component
import java.time.Instant

/**
 * 층([PlayerPercentileStratum])마다 풀과 표본의 줄 수를 읽는다. 가중치의 분자와 분모다
 * (`docs/superpowers/specs/2026-12-22-player-percentile-registration-weight-design.md` 4.2).
 *
 * 두 수에는 없는 태그와 빈 계정도 든다. 풀은 표시와 상태도 가리지 않는다. 줄이 없는 층은 키가 없다.
 *
 * 세기만 하고 쓰지 않는다.
 */
@Component
class PlayerPercentileStratumCountReader(
    private val valueRepository: PlayerPercentileValueJpaRepository,
    private val collectionPlayerRepository: CollectionPlayerJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
) {
    /** 받은 시각이 [receivedAfter] 보다 뒤이고 [receivedAtOrBefore] 이하인 값 줄의 수. */
    fun readSampleCounts(
        receivedAfter: Instant,
        receivedAtOrBefore: Instant,
    ): Map<Int, Long> =
        transactionRunner
            .run { _, _ ->
                valueRepository.countAllByStratum(
                    receivedAfter = receivedAfter,
                    receivedAtOrBefore = receivedAtOrBefore,
                    stratumSize = PlayerPercentileStratum.SIZE,
                )
            }.mapKeys { Math.toIntExact(it.key) }

    /** 풀 전체의 줄 수. 표본보다 뒤에 읽는다. 그래야 표본의 줄이 모두 풀의 수에 들어 가중치가 1 이상이 된다. */
    fun readPoolCounts(): Map<Int, Long> =
        transactionRunner
            .run { _, _ -> collectionPlayerRepository.countAllByStratum(stratumSize = PlayerPercentileStratum.SIZE) }
            .mapKeys { Math.toIntExact(it.key) }
}
