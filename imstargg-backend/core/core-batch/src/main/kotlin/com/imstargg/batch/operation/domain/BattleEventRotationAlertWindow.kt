package com.imstargg.batch.operation.domain

import java.time.Instant

/**
 * 매시 미등록 이벤트 알림이 처리할 로테이션 수집분의 수집 시각 구간. 시작은 포함하고 끝은 뺀다.
 *
 * 잡은 매시 10분에 돌고, 실행 인자 `window` 는 그때의 UTC epoch 초를 3600 으로 나눈 몫(그 시각)이다.
 * 구간은 앞 시각 10분부터 이번 시각 10분까지다. 저장 잡은 정각에 떠서 새 목록이 올 때까지 다시 받으므로 수집 시각이
 * 몇 분 늦을 수 있고, 10분을 넘긴 수집분은 다음 실행의 구간에 든다. 이어지는 `window` 의 구간은 겹치지 않고
 * 이어지므로 수집분마다 한 번만 처리되고, 처리했는지 남길 테이블이 필요 없다.
 */
data class BattleEventRotationAlertWindow(
    val start: Instant,
    val end: Instant,
) {
    companion object {
        private const val SECONDS_PER_HOUR = 3600L
        private const val START_OFFSET_SECONDS = -50 * 60L
        private const val END_OFFSET_SECONDS = 10 * 60L

        fun of(window: Long): BattleEventRotationAlertWindow {
            val hourStart = window * SECONDS_PER_HOUR
            return BattleEventRotationAlertWindow(
                start = Instant.ofEpochSecond(hourStart + START_OFFSET_SECONDS),
                end = Instant.ofEpochSecond(hourStart + END_OFFSET_SECONDS),
            )
        }
    }
}
