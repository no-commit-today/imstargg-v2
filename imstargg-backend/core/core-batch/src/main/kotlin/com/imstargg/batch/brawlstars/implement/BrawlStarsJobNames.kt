package com.imstargg.batch.brawlstars.implement

/**
 * brawlstars 의 잡·스텝 이름 가운데 잡 구성과 implement 가 함께 쓰는 것. 잡 구성이 이 이름으로 Job·Step 을 만들고,
 * 태스크는 알림 제목·로그 머리말에 쓴다. 운영 CronJob 이 `--job.name` 으로 잡 이름을 부르므로 값을 바꾸지 않는다.
 */
object BrawlStarsJobNames {
    const val BRAWL_STARS_API_LIST_SYNC_JOB = "brawlStarsApiListSyncJob"
    const val BATTLE_EVENT_ROTATION_SYNC_JOB = "battleEventRotationSyncJob"
    const val BRAWL_STARS_API_SPEC_TRACK_JOB = "brawlStarsApiSpecTrackJob"
    const val CLUB_RANKING_COLLECT_STEP = "clubRankingCollectStep"
    const val PLAYER_RANKING_COLLECT_STEP = "playerRankingCollectStep"
    const val BRAWLER_RANKING_COLLECT_STEP = "brawlerRankingCollectStep"
    const val CLUB_PROFILE_COLLECT_STEP = "clubProfileCollectStep"
    const val PLAYER_PROFILE_COLLECT_STEP = "playerProfileCollectStep"
}
