package com.imstargg.api.user.domain

import java.time.Duration

/**
 * 로그인해서 받은 세션.
 *
 * @property validPeriod 로그인한 때부터 세션이 끝날 때까지의 기간
 */
data class UserLogin(
    val token: UserSessionToken,
    val validPeriod: Duration,
)
