package com.imstargg.batch.operation.implement

/**
 * operation 의 잡·스텝 이름 가운데 잡 구성과 implement 가 함께 쓰는 것. 잡 구성이 이 이름으로 Job 을 만들고,
 * 태스크와 Writer 는 알림 제목·로그 머리말에 쓴다. 운영 CronJob 이 `--job.name` 으로 잡 이름을 부르므로 값을 바꾸지 않는다.
 */
object OperationJobNames {
    const val BATTLE_EVENT_REGISTRATION_ALERT_JOB = "battleEventRegistrationAlertJob"
    const val BATTLE_EVENT_ROTATION_ALERT_JOB = "battleEventRotationAlertJob"
    const val GAME_VERSION_ALERT_JOB = "gameVersionAlertJob"
    const val BRAWLER_SYNC_JOB = "brawlerSyncJob"
    const val BATTLE_EVENT_MODE_SYNC_JOB = "battleEventModeSyncJob"
    const val BRAWL_STARS_NEWS_COLLECT_JOB = "brawlStarsNewsCollectJob"
    const val BRAWL_STARS_NEWS_COLLECT_STEP = "brawlStarsNewsCollectStep"
}
