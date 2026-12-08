package com.imstargg.batch.operation.implement

/**
 * operation 의 알림 잡 이름. 잡 구성이 이 이름으로 Job 을 만들고, 태스크와 Writer 는 알림 제목·로그 머리말에 쓴다.
 * 운영 CronJob 이 `--job.name` 으로 이 이름을 부르므로 바꾸지 않는다.
 */
object AlertJobNames {
    const val BATTLE_EVENT_REGISTRATION = "battleEventRegistrationAlertJob"
    const val BATTLE_EVENT_ROTATION = "battleEventRotationAlertJob"
    const val GAME_VERSION = "gameVersionAlertJob"
}
