package com.imstargg.core.batch.domain.operation

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Instant

class BattleEventRotationAlertWindowTest {
    @Test
    fun `window 의 시각 10분 전 1시간 구간을 만든다`() {
        // when
        val window = BattleEventRotationAlertWindow.of(498_841L)

        // then
        assertThat(window.start).isEqualTo(Instant.parse("2026-11-28T00:10:00Z"))
        assertThat(window.end).isEqualTo(Instant.parse("2026-11-28T01:10:00Z"))
    }

    @Test
    fun `이어지는 window 의 구간은 겹치지 않고 이어진다`() {
        // when
        val first = BattleEventRotationAlertWindow.of(498_841L)
        val next = BattleEventRotationAlertWindow.of(498_842L)

        // then
        assertThat(first.end).isEqualTo(next.start)
    }
}
