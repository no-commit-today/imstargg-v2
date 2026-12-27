package com.imstargg.api.user.implement

import org.springframework.boot.context.properties.ConfigurationProperties
import java.time.Duration

/**
 * @property validPeriod 로그인하거나 마지막으로 연장한 때부터 세션이 끝날 때까지의 기간. 이 기간 동안 오지 않으면 로그아웃된다.
 * 연장은 하루에 한 번이라 하루보다 길어야 연장된다.
 * @property cap 사용자마다 살아 있는 세션의 상한. 넘으면 오래 쓰지 않은 것부터 지운다.
 */
@ConfigurationProperties("app.user.session")
data class UserSessionProperties(
    val validPeriod: Duration = Duration.ofDays(180),
    val cap: Int = 10,
) {
    init {
        require(validPeriod.isPositive) { "app.user.session.valid-period 는 0보다 커야 한다: $validPeriod" }
        require(cap > 0) { "app.user.session.cap 은 0보다 커야 한다: $cap" }
    }
}
