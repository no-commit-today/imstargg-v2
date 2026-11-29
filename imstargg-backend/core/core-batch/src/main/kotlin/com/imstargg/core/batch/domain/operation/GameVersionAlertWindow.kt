package com.imstargg.core.batch.domain.operation

import java.time.Instant

/**
 * 새 게임 버전 알림이 볼 커밋의 커밋 시각 구간. 시작은 포함하고 끝은 뺀다.
 *
 * 잡은 매일 00:40 UTC(09:40 KST)에 돌고, 실행 인자 `window` 는 그때의 UTC epoch 초를 86400 으로 나눈 몫(그날)이다.
 * 구간은 하루 전 00:40 부터 그날 00:40 까지다. 이어지는 `window` 의 구간은 겹치지 않고 이어지므로 커밋마다 한 번만
 * 보고, 본 것을 남길 테이블이 필요 없다.
 */
data class GameVersionAlertWindow(
    val start: Instant,
    val end: Instant,
) {
    companion object {
        private const val SECONDS_PER_DAY = 86400L
        private const val END_OFFSET_SECONDS = 40 * 60L

        fun of(window: Long): GameVersionAlertWindow {
            val end = window * SECONDS_PER_DAY + END_OFFSET_SECONDS
            return GameVersionAlertWindow(
                start = Instant.ofEpochSecond(end - SECONDS_PER_DAY),
                end = Instant.ofEpochSecond(end),
            )
        }
    }
}
