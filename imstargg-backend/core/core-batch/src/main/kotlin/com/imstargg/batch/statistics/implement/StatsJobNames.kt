package com.imstargg.batch.statistics.implement

/**
 * statistics 의 잡·스텝 이름 가운데 잡 구성과 implement 가 함께 쓰는 것. 잡 구성이 이 이름으로 Job 을 만들고,
 * 태스크는 로그 머리말에 쓴다. 운영 CronJob 이 `--job.name` 으로 잡 이름을 부르므로 값을 바꾸지 않는다.
 */
object StatsJobNames {
    const val BRAWLER_ITEM_OWNERSHIP_STATS_JOB = "brawlerItemOwnershipStatsJob"
    const val PLAYER_PERCENTILE_JOB = "playerPercentileJob"
}
