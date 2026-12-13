package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounter.Companion.MAX_RANKED_WINDOW_HOURS
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounter.Companion.MAX_TROPHY_WINDOW_DAYS
import org.springframework.boot.context.properties.ConfigurationProperties
import java.time.Duration

/**
 * 플레이어 백분위 잡의 설정(`docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.5 · 3.6). 기본값이 설계가 고정한 값이다.
 *
 * @property syncMargin 옮기기가 지점에서 거슬러 다시 읽는 여유. 저장 중인 트랜잭션이 끝나기를 기다린다.
 * @property syncPageSize 옮기기가 한 트랜잭션에서 읽는 스냅샷 줄 수.
 * @property trophyWindowDays 총 트로피 · 브롤러 트로피를 세는 창(일). 다시 세기는 7일 안의 줄만 읽으므로 1~7 이다.
 * @property rankedWindowDivisor 경쟁전 창은 시즌 나이(시간)를 이 수로 나눠 올림한 것이다.
 * @property rankedWindowCapHours 경쟁전 창의 상한(시간). 다시 세기는 168시간 안까지만 갈라 세므로 1~168 이다.
 * @property recountPageSize 다시 세기가 한 번에 읽는 값 줄 수.
 * @property keepGenerations 남길 분포 세대 수.
 */
@ConfigurationProperties(prefix = "app.statistics.player-percentile")
data class PlayerPercentileProperties(
    val syncMargin: Duration = Duration.ofMinutes(10),
    val syncPageSize: Long = 1_000,
    val trophyWindowDays: Int = 7,
    val rankedWindowDivisor: Int = 4,
    val rankedWindowCapHours: Int = 24,
    val recountPageSize: Long = 5_000,
    val keepGenerations: Int = 48,
) {
    init {
        require(!syncMargin.isNegative) { "syncMargin 은 음수일 수 없다: $syncMargin" }
        require(syncPageSize > 0) { "syncPageSize 는 1 이상이어야 한다: $syncPageSize" }
        // 창이 범위 밖이면 실행마다 다시 세기가 실패한다 — 기동에서 먼저 실패시킨다
        require(trophyWindowDays in 1..MAX_TROPHY_WINDOW_DAYS) {
            "trophyWindowDays 는 1~${MAX_TROPHY_WINDOW_DAYS} 이어야 한다: $trophyWindowDays"
        }
        require(rankedWindowDivisor >= 1) { "rankedWindowDivisor 는 1 이상이어야 한다: $rankedWindowDivisor" }
        require(rankedWindowCapHours in 1..MAX_RANKED_WINDOW_HOURS) {
            "rankedWindowCapHours 는 1~${MAX_RANKED_WINDOW_HOURS} 이어야 한다: $rankedWindowCapHours"
        }
        require(recountPageSize > 0) { "recountPageSize 는 1 이상이어야 한다: $recountPageSize" }
        require(keepGenerations > 0) { "keepGenerations 는 1 이상이어야 한다: $keepGenerations" }
    }
}
