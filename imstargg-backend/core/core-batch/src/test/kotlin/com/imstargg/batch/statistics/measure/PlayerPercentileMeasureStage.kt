package com.imstargg.batch.statistics.measure

/**
 * 잰 단계 하나.
 *
 * @property statements Hibernate 가 준비한 문장 수(`Statistics.prepareStatementCount`). 네이티브 JDBC 의 문장은 들지 않는다.
 * @property blocksRead `pg_stat_database.blks_read` 의 차이(DB 전체. 자동 정리가 돌면 그 몫도 든다).
 * @property blocksHit `pg_stat_database.blks_hit` 의 차이.
 * @property valueTableBlocksRead 값 테이블의 본체 · 인덱스 · TOAST 에서 읽은 쪽 수(`pg_statio_user_tables`).
 * @property maxUsedHeapBytes 단계 동안 10ms 마다와 쪽마다 읽은 `Runtime` 의 사용 힙 가운데 가장 큰 값. 아직 거두지 않은 쓰레기가 든다.
 * @property fullGcCount 늙은 세대까지 거둔 GC(SerialGC 의 MarkSweepCompact) 수. [gcCount] 에 든다.
 * @property maxOldGenAfterGcBytes 단계 안에서 늙은 세대를 거둔 직후의 사용량 가운데 가장 큰 값. 살아 남은 것의 크기다. 거두지 않았으면 -1.
 * @property vacuumRunning 단계의 앞뒤에 돌고 있던 VACUUM 수(`pg_stat_progress_vacuum`)의 큰 쪽.
 */
data class PlayerPercentileMeasureStage(
    val name: String,
    val elapsedMillis: Long,
    val statements: Long,
    val blocksRead: Long,
    val blocksHit: Long,
    val valueTableBlocksRead: Long,
    val valueTableBlocksHit: Long,
    val maxUsedHeapBytes: Long,
    val gcCount: Long,
    val gcMillis: Long,
    val fullGcCount: Long,
    val maxOldGenAfterGcBytes: Long,
    val vacuumRunning: Int,
)
