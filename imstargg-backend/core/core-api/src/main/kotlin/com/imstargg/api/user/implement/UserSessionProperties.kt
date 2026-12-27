package com.imstargg.api.user.implement

import org.springframework.boot.context.properties.ConfigurationProperties
import java.time.Duration

/**
 * @property validPeriod 로그인한 때부터 세션이 끝날 때까지의 기간. 쓴다고 늘어나지 않는다.
 * @property cap 사용자마다 살아 있는 세션의 상한. 넘으면 오래된 것부터 지운다.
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
