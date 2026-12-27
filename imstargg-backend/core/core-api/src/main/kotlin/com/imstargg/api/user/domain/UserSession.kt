package com.imstargg.api.user.domain

import java.time.Instant

data class UserSession(
    val id: Long,
    val expiresAt: Instant,
) {
    /** [expiresAt] 과 같은 시각부터 끝난 것이다 */
    fun isExpired(now: Instant): Boolean = !now.isBefore(expiresAt)
}
