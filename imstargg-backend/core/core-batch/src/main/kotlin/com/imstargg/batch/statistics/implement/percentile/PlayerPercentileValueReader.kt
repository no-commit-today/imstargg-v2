package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileAccount
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileValueJpaRepository
import org.springframework.stereotype.Component
import java.time.Instant

/**
 * 백분위 값 테이블을 받은 시각부터 흘려 읽는다(`docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.5 의 다시 세기).
 *
 * (받은 시각, ID) 차례로 쪽마다 [JpaBatchTransactionRunner] 의 트랜잭션 하나에서 읽는다. 배치 스텝에는 스텝 동안 살아 있는
 * 영속성 컨텍스트가 있어 그 밖에서 읽으면 거기에 쌓일 수 있기 때문이다. 줄은 엔티티가 아닌 조회 결과다.
 *
 * 값 테이블만 읽고 쓰지 않는다.
 */
@Component
class PlayerPercentileValueReader(
    private val valueRepository: PlayerPercentileValueJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
    private val properties: PlayerPercentileProperties,
) {
    /**
     * 받은 시각이 [from] 이상인 줄을 빈 쪽이 올 때까지 읽어 줄마다 [consume] 에 넘기고, 읽은 줄 수를 돌려준다.
     * 값이 없는 정수 열은 0, 트로피 묶음이 없으면 빈 묶음으로 넘긴다.
     */
    fun read(
        from: Instant,
        consume: (PlayerPercentileAccount) -> Unit,
    ): Long {
        var readCount = 0L
        var startReceivedAt = from
        var startCollectionPlayerId = 0L
        while (true) {
            val lastRow =
                readPage(startReceivedAt = startReceivedAt, startCollectionPlayerId = startCollectionPlayerId) { account ->
                    consume(account)
                    readCount++
                } ?: return readCount
            startReceivedAt = lastRow.receivedAt
            startCollectionPlayerId = lastRow.collectionPlayerId
        }
    }

    /**
     * 시작 키 뒤의 한 쪽을 읽어 트랜잭션이 끝난 뒤 줄마다 [consume] 에 넘기고, 쪽의 마지막 줄을 돌려준다. 빈 쪽이면 null 이다.
     * 쪽의 줄은 이 함수 밖으로 들고 나가지 않는다. 다음 쪽을 읽는 동안 앞 쪽이 힙에 남지 않게 하려는 것이다.
     */
    private fun readPage(
        startReceivedAt: Instant,
        startCollectionPlayerId: Long,
        consume: (PlayerPercentileAccount) -> Unit,
    ): PlayerPercentileValueRow? {
        val rows =
            transactionRunner.run { _, _ ->
                valueRepository.findAllRowsAfter(
                    receivedAt = startReceivedAt,
                    collectionPlayerId = startCollectionPlayerId,
                    limit = properties.recountPageSize,
                )
            }
        rows.forEach { consume(toAccount(it)) }
        return rows.lastOrNull()
    }

    /** 트로피 묶음은 복사하지 않고 그대로 넘긴다. */
    private fun toAccount(row: PlayerPercentileValueRow): PlayerPercentileAccount =
        PlayerPercentileAccount(
            collectionPlayerId = row.collectionPlayerId,
            receivedAt = row.receivedAt,
            found = row.result == CollectionPlayerSnapshotResult.FOUND,
            trophies = row.trophies ?: 0,
            highestTrophies = row.highestTrophies ?: 0,
            expLevel = row.expLevel ?: 0,
            brawlerCount = row.brawlerCount ?: 0,
            victories3vs3 = row.victories3vs3 ?: 0,
            victoriesSolo = row.victoriesSolo ?: 0,
            victoriesDuo = row.victoriesDuo ?: 0,
            rankedSeasonId = row.rankedSeasonId ?: 0,
            rankedRank = row.rankedRank ?: 0,
            rankedElo = row.rankedElo ?: 0,
            highestSeasonRankedElo = row.highestSeasonRankedElo ?: 0,
            trophiesByBrawlerId = row.brawlerTrophies ?: emptyMap(),
        )
}
