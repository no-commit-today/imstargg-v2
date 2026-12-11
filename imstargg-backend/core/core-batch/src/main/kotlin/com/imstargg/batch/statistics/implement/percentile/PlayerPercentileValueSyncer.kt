package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.core.enums.PlayerEmptyAccountPolicy
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerSnapshotJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileCheckpointJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileValueJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.data.repository.findByIdOrNull
import org.springframework.stereotype.Component
import java.time.Instant

private val log = KotlinLogging.logger {}

/**
 * 플레이어 스냅샷을 백분위 값 테이블로 옮긴다(`docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.5 의 옮기기).
 *
 * 지점에서 여유만큼 거슬러 간 때부터 받은 스냅샷을 (받은 시각, ID) 차례로 쪽마다 읽는다. 쪽마다 [JpaBatchTransactionRunner] 의
 * 트랜잭션 하나에서 스냅샷을 읽고 값 줄을 쓴다. 배치 스텝에는 스텝 동안 살아 있는 영속성 컨텍스트가 있어, 그 밖에서 읽으면
 * 브롤러 묶음이 든 스냅샷 엔티티가 끝까지 쌓이기 때문이다. 그래서 [sync] 와 그것을 부르는 쪽에 `@Transactional` 을 걸지 않는다.
 *
 * 체크포인트는 처음 읽은 인스턴스를 끝까지 들고 있다가 끝에서 올린다. 그 사이 다른 실행이 체크포인트를 올렸으면
 * `ObjectOptimisticLockingFailureException` 을 던진다. 겹침을 알릴 뿐이고, 앞서 커밋한 쪽의 값 줄은 남는다.
 *
 * 스냅샷 테이블은 읽기만 하고 풀 테이블은 읽지 않는다.
 */
@Component
class PlayerPercentileValueSyncer(
    private val snapshotRepository: CollectionPlayerSnapshotJpaRepository,
    private val valueRepository: PlayerPercentileValueJpaRepository,
    private val checkpointRepository: PlayerPercentileCheckpointJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
    private val properties: PlayerPercentileProperties,
) {
    /**
     * @param syncFrom 지점 대신 여기서부터 옮긴다. 없으면 지점에서 여유만큼 거슬러 간 때, 지점도 없으면 처음부터다.
     * @param overwrite 값 줄의 받은 시각이 스냅샷과 같아도 고쳐 쓴다. 받은 시각이 더 늦은 값 줄은 이때도 덮지 않는다.
     */
    fun sync(
        syncFrom: Instant?,
        overwrite: Boolean,
    ): PlayerPercentileSyncResult {
        val startedAt = System.nanoTime()
        val checkpoint = readCheckpoint()
        val previousSyncedReceivedAt = checkpoint.syncedReceivedAt
        val tally =
            Tally(
                startReceivedAt = syncFrom ?: previousSyncedReceivedAt?.minus(properties.syncMargin) ?: Instant.EPOCH,
            )
        do {
            val pageReadCount = syncPage(overwrite = overwrite, tally = tally)
        } while (pageReadCount == properties.syncPageSize)

        // syncFrom 으로 되돌린 실행도 지점을 앞 지점보다 이르게 내리지 않는다
        val syncedReceivedAt = listOfNotNull(previousSyncedReceivedAt, tally.latestReceivedAt).maxOrNull()
        // 읽은 줄이 없어도 올린다. 겹친 실행이 버전 충돌로 드러나게 하려는 것이다
        transactionRunner.run { _, _ ->
            checkpoint.advance(syncedReceivedAt)
            checkpointRepository.saveAndFlush(checkpoint)
        }
        return PlayerPercentileSyncResult(
            readCount = tally.readCount,
            insertedCount = tally.insertedCount,
            updatedCount = tally.updatedCount,
            skippedCount = tally.skippedCount,
            foundCount = tally.foundCount,
            notFoundCount = tally.notFoundCount,
            emptyAccountCount = tally.emptyAccountCount,
            brawlerCountSum = tally.brawlerCountSum,
            previousSyncedReceivedAt = previousSyncedReceivedAt,
            syncedReceivedAt = syncedReceivedAt,
            elapsedMillis = (System.nanoTime() - startedAt) / 1_000_000,
        )
    }

    /** 체크포인트를 읽는다. 없으면 지점이 없는 줄을 넣는다. */
    private fun readCheckpoint(): PlayerPercentileCheckpointEntity =
        transactionRunner.run { _, _ ->
            checkpointRepository.findByIdOrNull(PlayerPercentileCheckpointEntity.SINGLETON_ID)
                ?: checkpointRepository.saveAndFlush(PlayerPercentileCheckpointEntity())
        }

    /** [tally] 의 시작 키 뒤의 한 쪽을 한 트랜잭션에서 옮기고 읽은 줄 수를 돌려준다. */
    private fun syncPage(
        overwrite: Boolean,
        tally: Tally,
    ): Long =
        transactionRunner.run { entityManager, _ ->
            val rows = readPage(startReceivedAt = tally.startReceivedAt, startCollectionPlayerId = tally.startCollectionPlayerId)
            if (rows.isNotEmpty()) {
                writePage(rows = rows, overwrite = overwrite, tally = tally)
                entityManager.flush()
                entityManager.clear()
            }
            rows.size.toLong()
        }

    private fun readPage(
        startReceivedAt: Instant,
        startCollectionPlayerId: Long,
    ): List<PlayerPercentileValueRow> =
        try {
            snapshotRepository
                .findAllAfter(
                    receivedAt = startReceivedAt,
                    collectionPlayerId = startCollectionPlayerId,
                    limit = properties.syncPageSize,
                ).map(PlayerPercentileValueMapper::toRow)
        } catch (e: Exception) {
            // 지점이 나아가지 않아 다음 실행도 같은 쪽에서 멈춘다. 운영 문서의 진단 SQL 이 이 키로 깨진 줄을 찾는다
            log.error(e) {
                "[플레이어 백분위] 스냅샷 쪽을 읽지 못했다 " +
                    "receivedAt=$startReceivedAt, collectionPlayerId=$startCollectionPlayerId, pageSize=${properties.syncPageSize}"
            }
            throw e
        }

    private fun writePage(
        rows: List<PlayerPercentileValueRow>,
        overwrite: Boolean,
        tally: Tally,
    ) {
        val currentById = valueRepository.findAllById(rows.map { it.collectionPlayerId }).associateBy { it.collectionPlayerId }
        val newValues = mutableListOf<PlayerPercentileValueEntity>()
        rows.forEach { row ->
            tally.read(row)
            val current = currentById[row.collectionPlayerId]
            when {
                current == null -> {
                    newValues += PlayerPercentileValueEntity.from(row)
                    tally.inserted(row)
                }
                current.receivedAt.isAfter(row.receivedAt) -> tally.skipped()
                current.receivedAt == row.receivedAt && !overwrite -> tally.skipped()
                else -> {
                    current.update(row)
                    tally.updated(row)
                }
            }
        }
        valueRepository.saveAll(newValues)
    }

    /** 한 번의 옮기기 동안 세어 둔 수와 다음 쪽의 시작 키. */
    private class Tally(
        var startReceivedAt: Instant,
    ) {
        var startCollectionPlayerId = 0L
        var latestReceivedAt: Instant? = null
        var readCount = 0L
        var insertedCount = 0L
        var updatedCount = 0L
        var skippedCount = 0L
        var foundCount = 0L
        var notFoundCount = 0L
        var emptyAccountCount = 0L
        var brawlerCountSum = 0L

        /** 줄은 (받은 시각, ID) 차례로 오므로 마지막에 읽은 줄이 다음 쪽의 시작 키이고 가장 늦은 받은 시각이다. */
        fun read(row: PlayerPercentileValueRow) {
            readCount++
            startReceivedAt = row.receivedAt
            startCollectionPlayerId = row.collectionPlayerId
            latestReceivedAt = row.receivedAt
        }

        fun inserted(row: PlayerPercentileValueRow) {
            insertedCount++
            written(row)
        }

        fun updated(row: PlayerPercentileValueRow) {
            updatedCount++
            written(row)
        }

        fun skipped() {
            skippedCount++
        }

        /** 구성은 쓴 줄에서만 센다. 빈 계정은 있는 계정의 줄에서만 가린다. 값이 없는 열은 다시 세기처럼 0 으로 본다. */
        private fun written(row: PlayerPercentileValueRow) {
            when (row.result) {
                CollectionPlayerSnapshotResult.NOT_FOUND -> notFoundCount++
                CollectionPlayerSnapshotResult.FOUND -> {
                    foundCount++
                    brawlerCountSum += row.brawlerCount ?: 0
                    val isEmptyAccount =
                        PlayerEmptyAccountPolicy.isEmpty(
                            trophies = row.trophies ?: 0,
                            highestTrophies = row.highestTrophies ?: 0,
                            expLevel = row.expLevel ?: 0,
                            brawlerCount = row.brawlerCount ?: 0,
                            victories3vs3 = row.victories3vs3 ?: 0,
                            victoriesSolo = row.victoriesSolo ?: 0,
                            victoriesDuo = row.victoriesDuo ?: 0,
                        )
                    if (isEmptyAccount) emptyAccountCount++
                }
            }
        }
    }
}
