package com.imstargg.api.user.domain

import java.time.Duration

/**
 * 로그인하거나 연장해서 받은 세션.
 *
 * @property validPeriod 받은 때부터 세션이 끝날 때까지의 기간
 */
data class UserLogin(
    val token: UserSessionToken,
    val validPeriod: Duration,
)
