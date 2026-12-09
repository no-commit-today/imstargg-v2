package com.imstargg.batch.statistics.domain

/** 키 하나의 승·패·무 횟수와 그 합. */
data class BattleResultCount(
    val victoryCount: Long,
    val defeatCount: Long,
    val drawCount: Long,
) {
    val totalCount: Long get() = victoryCount + defeatCount + drawCount
}
