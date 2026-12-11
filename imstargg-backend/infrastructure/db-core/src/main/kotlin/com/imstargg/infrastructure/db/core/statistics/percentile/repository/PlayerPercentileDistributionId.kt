package com.imstargg.infrastructure.db.core.statistics.percentile.repository

/** 분포 줄의 ID 만 읽는 투영이다. 묶음(counts)을 읽지 않는다. */
interface PlayerPercentileDistributionId {
    val id: Long
}
