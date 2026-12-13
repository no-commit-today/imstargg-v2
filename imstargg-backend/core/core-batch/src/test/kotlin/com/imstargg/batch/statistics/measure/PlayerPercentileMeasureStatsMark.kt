package com.imstargg.batch.statistics.measure

/**
 * [PlayerPercentileMeasureRecorder] 가 단계의 경계에서 읽은 DB 통계. 두 경계의 차이가 그 단계의 값이다.
 *
 * @property valueAutovacuumCount 값 테이블의 `autovacuum_count`.
 */
data class PlayerPercentileMeasureStatsMark(
    val blocksRead: Long,
    val blocksHit: Long,
    val valueTableBlocksRead: Long,
    val valueTableBlocksHit: Long,
    val vacuumRunning: Int,
    val valueAutovacuumCount: Long,
)
