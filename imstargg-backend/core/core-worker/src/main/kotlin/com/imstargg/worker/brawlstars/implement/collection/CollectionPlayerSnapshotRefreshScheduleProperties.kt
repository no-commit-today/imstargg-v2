package com.imstargg.worker.brawlstars.implement.collection

import org.springframework.boot.context.properties.ConfigurationProperties
import java.time.Duration

/**
 * @property interval 틱 주기(fixed-rate). 앞 틱의 일이 아직 돌고 있으면 그 틱은 새로 고르지 않고 넘긴다.
 * @property playerCount 한 틱에 새로 받는 계정 수. 파드당 초당 호출 수는 playerCount / interval 이다.
 * @property candidateMultiplier 한 틱에 쓸 수 있는 후보의 목표를 정한다: `ceil(playerCount × 이 배수 × 0.87)`(표시 전과 같은 평균 수).
 *   고르는 ID 의 수는 이 목표를 표시된 줄의 비율로 나눠 늘고, 상한은 `playerCount × 이 배수 × 10` 이다.
 *   후보 가운데 스냅샷이 없거나 오래된 것부터 받는다.
 * @property concurrency 함께 도는 새로 받기의 상한. 워커의 DB 연결(파드당 5)을 갱신 · 전투 수집과 나눠 쓴다.
 * @property summaryInterval 요약 로그를 남기는 주기.
 */
@ConfigurationProperties(prefix = "app.schedule.collection-player-snapshot-refresh")
data class CollectionPlayerSnapshotRefreshScheduleProperties(
    val enabled: Boolean = false,
    val interval: Duration = Duration.ofSeconds(2),
    val playerCount: Int = 5,
    val candidateMultiplier: Int = 10,
    val concurrency: Int = 2,
    val summaryInterval: Duration = Duration.ofMinutes(5),
) {
    init {
        require(playerCount > 0) { "playerCount 는 1 이상이어야 한다: $playerCount" }
        require(candidateMultiplier > 0) { "candidateMultiplier 는 1 이상이어야 한다: $candidateMultiplier" }
        // 0 이하면 Semaphore 가 허가를 주지 않아 수집이 예외·로그 없이 영원히 멈춘다 — 기동에서 실패시킨다
        require(concurrency > 0) { "concurrency 는 1 이상이어야 한다: $concurrency" }
    }
}
