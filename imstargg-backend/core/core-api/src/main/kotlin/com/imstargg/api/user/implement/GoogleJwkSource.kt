package com.imstargg.api.user.implement

import com.nimbusds.jose.jwk.JWK
import com.nimbusds.jose.jwk.JWKSelector
import com.nimbusds.jose.jwk.source.JWKSource
import com.nimbusds.jose.jwk.source.JWKSourceBuilder
import com.nimbusds.jose.proc.SecurityContext
import com.nimbusds.jose.util.DefaultResourceRetriever
import org.springframework.stereotype.Component
import java.net.URI

/**
 * 구글이 ID 토큰의 서명에 쓰는 공개키. 처음 쓸 때 받아 한 시간 동안 다시 쓴다.
 *
 * 받아 둔 키를 요청들이 함께 쓰도록 하나만 만든다.
 */
@Component
class GoogleJwkSource : JWKSource<SecurityContext> {
    private val delegate: JWKSource<SecurityContext> =
        JWKSourceBuilder
            .create<SecurityContext>(
                URI(JWK_SET_URL).toURL(),
                DefaultResourceRetriever(CONNECT_TIMEOUT_MILLIS, READ_TIMEOUT_MILLIS, SIZE_LIMIT_BYTES),
            ).cache(CACHE_TIME_TO_LIVE_MILLIS, CACHE_REFRESH_TIMEOUT_MILLIS)
            .build()

    override fun get(
        jwkSelector: JWKSelector,
        context: SecurityContext?,
    ): List<JWK> = delegate.get(jwkSelector, context)

    companion object {
        private const val JWK_SET_URL = "https://www.googleapis.com/oauth2/v3/certs"
        private const val CONNECT_TIMEOUT_MILLIS = 3_000
        private const val READ_TIMEOUT_MILLIS = 3_000
        private const val SIZE_LIMIT_BYTES = 50 * 1024
        private const val CACHE_TIME_TO_LIVE_MILLIS = 3_600_000L
        private const val CACHE_REFRESH_TIMEOUT_MILLIS = 10_000L
    }
}
