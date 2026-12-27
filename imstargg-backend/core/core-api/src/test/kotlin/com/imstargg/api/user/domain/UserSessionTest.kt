package com.imstargg.api.user.domain

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import java.time.Duration
import java.time.Instant

class UserSessionTest {
    private val now = Instant.parse("2026-12-27T00:00:00Z")
    private val validPeriod = Duration.ofDays(180)

    @Test
    fun `마지막으로 기간을 센 지 하루가 되면 연장할 수 있다`() {
        // given
        val sut = sessionCountedFrom(now.minus(Duration.ofDays(1)))

        // when
        val result = sut.canExtend(now = now, validPeriod = validPeriod)

        // then
        assertThat(result).isTrue()
    }

    @Test
    fun `하루가 되지 않았으면 연장하지 않는다`() {
        // given
        val sut = sessionCountedFrom(now.minus(Duration.ofDays(1)).plusMillis(1))

        // when
        val result = sut.canExtend(now = now, validPeriod = validPeriod)

        // then
        assertThat(result).isFalse()
    }

    @Test
    fun `끝난 세션은 연장할 수 없다`() {
        // given
        val sut = UserSession(id = 1, expiresAt = now)

        // when
        val result = sut.canExtend(now = now, validPeriod = validPeriod)

        // then
        assertThat(result).isFalse()
    }

    @Test
    fun `설정한 기간을 줄여도 이미 받은 만료를 앞당기지 않는다`() {
        // given
        val sut = sessionCountedFrom(now.minus(Duration.ofDays(1)))

        // when
        val result = sut.canExtend(now = now, validPeriod = Duration.ofDays(30))

        // then
        assertThat(result).isFalse()
    }

    @Test
    fun `연장하면 지금부터 기간을 다시 센다`() {
        // given
        val sut = sessionCountedFrom(now.minus(Duration.ofDays(100)))

        // when
        val result = sut.extend(now = now, validPeriod = validPeriod)

        // then
        assertThat(result).isEqualTo(UserSession(id = 1, expiresAt = now.plus(validPeriod)))
    }

    @Test
    fun `연장할 수 없는 세션을 연장하면 예외다`() {
        // given
        val sut = sessionCountedFrom(now)

        // when
        val ex = catchThrowableOfType(IllegalStateException::class.java) { sut.extend(now = now, validPeriod = validPeriod) }

        // then
        assertThat(ex).isNotNull()
    }

    private fun sessionCountedFrom(countedFrom: Instant) = UserSession(id = 1, expiresAt = countedFrom.plus(validPeriod))
}
