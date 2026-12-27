package com.imstargg.api.user.implement

import org.springframework.boot.context.properties.ConfigurationProperties

/**
 * @property clientId 구글 콘솔에서 만든 웹 클라이언트의 ID. 브라우저에 드러나는 공개 값이다.
 */
@ConfigurationProperties("app.user.google")
data class GoogleLoginProperties(
    val clientId: String,
) {
    init {
        require(clientId.isNotBlank()) { "app.user.google.client-id 가 비어 있다" }
    }
}
