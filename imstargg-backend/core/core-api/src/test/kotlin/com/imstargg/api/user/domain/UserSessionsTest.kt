package com.imstargg.api.user.domain

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Instant

/** ID 가 클수록 나중에 만든 세션이다 */
class UserSessionsTest {
    private val now = Instant.parse("2026-12-27T00:00:00Z")

    @Test
    fun `끝난 세션은 상한과 무관하게 지운다`() {
        // given
        val sut = UserSessions(listOf(expiredSession(1), aliveSession(2), aliveSession(3)))

        // when
        val result = sut.findAllDeletable(now = now, cap = 10)

        // then
        assertThat(result.map { it.id }).containsExactly(1L)
    }

    @Test
    fun `새 세션까지 상한을 넘으면 오래된 것을 지운다`() {
        // given - 저장소는 순서를 정하지 않는다
        val sut = UserSessions((10L downTo 1L).map { aliveSession(it) })

        // when
        val result = sut.findAllDeletable(now = now, cap = 10)

        // then
        assertThat(result.map { it.id }).containsExactly(1L)
    }

    @Test
    fun `먼저 로그인했어도 최근에 연장한 세션은 남기고, 오래 쓰지 않은 것을 지운다`() {
        // given
        val extended = UserSession(id = 1, expiresAt = now.plusSeconds(30))
        val unused = UserSession(id = 2, expiresAt = now.plusSeconds(10))
        val recent = UserSession(id = 3, expiresAt = now.plusSeconds(20))
        val sut = UserSessions(listOf(extended, unused, recent))

        // when
        val result = sut.findAllDeletable(now = now, cap = 3)

        // then
        assertThat(result).containsExactly(unused)
    }

    @Test
    fun `상한을 줄이면 넘는 것을 한 번에 지운다`() {
        // given
        val sut = UserSessions((1L..10L).map { aliveSession(it) })

        // when
        val result = sut.findAllDeletable(now = now, cap = 3)

        // then
        assertThat(result.map { it.id }).containsExactlyElementsOf(1L..8L)
    }

    @Test
    fun `상한 안이면 지우지 않는다`() {
        // given
        val sut = UserSessions((1L..9L).map { aliveSession(it) })

        // when
        val result = sut.findAllDeletable(now = now, cap = 10)

        // then
        assertThat(result).isEmpty()
    }

    private fun aliveSession(id: Long) = UserSession(id = id, expiresAt = now.plusMillis(1))

    /** 끝나는 시각과 같은 때부터 끝난 것이다 */
    private fun expiredSession(id: Long) = UserSession(id = id, expiresAt = now)
}
