package com.imstargg.api.user.controller

import com.imstargg.api.user.domain.UserLogin
import com.imstargg.api.user.domain.UserSessionToken
import jakarta.servlet.http.HttpServletRequest
import org.springframework.http.ResponseCookie
import java.time.Duration

/**
 * 세션 토큰을 담는 쿠키.
 *
 * 이름의 `__Host-` 는 다른 하위 도메인이 이 쿠키를 심거나 덮지 못하게 한다. 브라우저는 `Secure` 와 `Path=/` 가 있고
 * `Domain` 이 없을 때만 이 이름을 받는다.
 */
object UserSessionCookie {
    const val NAME = "__Host-session"

    fun create(login: UserLogin): ResponseCookie = build(login.token.value, login.validPeriod)

    /** 브라우저가 쿠키를 지우게 한다. 이때도 위의 조건이 맞아야 브라우저가 받는다 */
    fun delete(): ResponseCookie = build("", Duration.ZERO)

    /** 쿠키가 없거나 비면 null */
    fun read(request: HttpServletRequest): UserSessionToken? =
        request.cookies
            ?.firstOrNull { it.name == NAME }
            ?.value
            ?.takeIf { it.isNotBlank() }
            ?.let { UserSessionToken(it) }

    private fun build(
        value: String,
        maxAge: Duration,
    ): ResponseCookie =
        ResponseCookie
            .from(NAME, value)
            .path("/")
            .maxAge(maxAge)
            .httpOnly(true)
            .secure(true)
            .sameSite("Lax")
            .build()
}
