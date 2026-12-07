package com.imstargg.support.datetime

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

class KoreaDateTimeExtensionsTest {
    @Test
    fun `서비스의 시간대는 서울이다`() {
        assertThat(KOREA_ZONE).isEqualTo(ZoneId.of("Asia/Seoul"))
    }

    @Test
    fun `한국 자정 직전의 시각은 그날의 날짜다`() {
        assertThat(Instant.parse("2026-01-01T14:59:59Z").toKoreaLocalDate()).isEqualTo(LocalDate.of(2026, 1, 1))
    }

    @Test
    fun `한국 자정의 시각은 다음 날의 날짜다`() {
        assertThat(Instant.parse("2026-01-01T15:00:00Z").toKoreaLocalDate()).isEqualTo(LocalDate.of(2026, 1, 2))
    }
}
