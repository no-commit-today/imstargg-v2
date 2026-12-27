package com.imstargg.api.user.domain

import java.time.Instant

/** 한 사용자의 세션 */
class UserSessions(
    private val values: List<UserSession>,
) {
    /**
     * 새 세션을 만들기 전에 지울 것: 끝난 것 전부와, 새 세션을 더하면 [cap] 을 넘기게 되는 오래된 것.
     *
     * 끝난 세션은 [cap] 에 세지 않는다. ID 는 만든 차례로 커지므로 작은 것이 오래된 것이다.
     */
    fun findAllDeletable(
        now: Instant,
        cap: Int,
    ): List<UserSession> {
        val (expired, alive) = values.partition { it.isExpired(now) }
        return expired + alive.sortedBy { it.id }.dropLast(cap - 1)
    }
}
