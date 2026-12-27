package com.imstargg.api.user.domain

import java.time.Duration
import java.time.Instant

data class UserSession(
    val id: Long,
    val expiresAt: Instant,
) {
    /** [expiresAt] 과 같은 시각부터 끝난 것이다 */
    fun isExpired(now: Instant): Boolean = !now.isBefore(expiresAt)

    /**
     * 연장하면 만료가 [EXTENSION_INTERVAL] 이상 늦춰질 때만 연장한다. 그래서 자주 와도 세션마다 하루에 한 번만 쓴다.
     *
     * 설정한 기간을 줄였을 때 이미 받은 만료를 앞당기지도 않는다.
     */
    fun canExtend(
        now: Instant,
        validPeriod: Duration,
    ): Boolean = !isExpired(now) && !now.plus(validPeriod).isBefore(expiresAt.plus(EXTENSION_INTERVAL))

    /** [now] 부터 [validPeriod] 를 다시 센다 */
    fun extend(
        now: Instant,
        validPeriod: Duration,
    ): UserSession {
        check(canExtend(now = now, validPeriod = validPeriod)) { "연장할 수 없는 세션이다: id=$id, expiresAt=$expiresAt, now=$now" }
        return copy(expiresAt = now.plus(validPeriod))
    }

    companion object {
        private val EXTENSION_INTERVAL = Duration.ofDays(1)
    }
}
