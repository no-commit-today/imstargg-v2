package com.imstargg.worker.brawlstars.implement.collection

import org.springframework.boot.context.properties.ConfigurationProperties
import java.time.Duration

/**
 * @property enabled 켜면 스케줄러 빈이 생긴다. 운영 프로필만 켠다. 끌 때는 배포 값에 환경 변수 `APP_SCHEDULE_COLLECTIONFULLBATTLE_ENABLED=false` 를 더한다.
 * @property interval 틱 주기(fixed-rate). 앞 틱이 아직 돌고 있으면 그 틱은 넘긴다.
 * @property playerCount 한 틱에 뽑아 차례로 부르는 플레이어 수. 파드당 초당 호출 수는 playerCount / interval 이다.
 * @property summaryInterval 요약 로그를 남기는 주기.
 */
@ConfigurationProperties(prefix = "app.schedule.collection-full-battle")
data class CollectionFullBattleScheduleProperties(
    val enabled: Boolean = false,
    val interval: Duration = Duration.ofSeconds(12),
    val playerCount: Int = 1,
    val summaryInterval: Duration = Duration.ofMinutes(5),
) {
    init {
        require(playerCount > 0) { "playerCount 는 1 이상이어야 한다: $playerCount" }
    }
}
