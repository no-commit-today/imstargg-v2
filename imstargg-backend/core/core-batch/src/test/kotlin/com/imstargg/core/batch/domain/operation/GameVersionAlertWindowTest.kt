package com.imstargg.core.batch.domain.operation

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Instant

class GameVersionAlertWindowTest {
    @Test
    fun `window 의 하루 전 00시 40분부터 그날 00시 40분까지의 구간을 만든다`() {
        // when
        val window = GameVersionAlertWindow.of(20_762L)

        // then
        assertThat(window.start).isEqualTo(Instant.parse("2026-11-04T00:40:00Z"))
        assertThat(window.end).isEqualTo(Instant.parse("2026-11-05T00:40:00Z"))
    }

    @Test
    fun `이어지는 window 의 구간은 겹치지 않고 이어진다`() {
        // when
        val first = GameVersionAlertWindow.of(20_762L)
        val next = GameVersionAlertWindow.of(20_763L)

        // then
        assertThat(first.end).isEqualTo(next.start)
    }
}
