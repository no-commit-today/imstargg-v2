package com.imstargg.api.user.implement

import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.api.user.domain.ProviderUserId
import com.imstargg.core.enums.user.UserProvider
import com.nimbusds.jose.JWSAlgorithm
import com.nimbusds.jose.KeySourceException
import com.nimbusds.jose.jwk.source.JWKSource
import com.nimbusds.jose.jwk.source.RateLimitReachedException
import com.nimbusds.jose.proc.JWSVerificationKeySelector
import com.nimbusds.jose.proc.SecurityContext
import com.nimbusds.jwt.JWTClaimsSet
import com.nimbusds.jwt.proc.DefaultJWTClaimsVerifier
import com.nimbusds.jwt.proc.DefaultJWTProcessor
import org.springframework.stereotype.Component
import java.time.Clock
import java.util.Date

/**
 * 브라우저가 보낸 구글 ID 토큰을 확인한다.
 *
 * 토큰이 잘못되면 `INVALID_GOOGLE_ID_TOKEN` 이고, 구글 공개키를 받지 못하면 [KeySourceException] 을 그대로 올린다.
 * 라이브러리의 예외에는 토큰의 내용이 실릴 수 있어 [CoreException] 의 메시지나 원인으로 싣지 않는다.
 */
@Component
class GoogleLoginVerifier(
    jwkSource: JWKSource<SecurityContext>,
    private val properties: GoogleLoginProperties,
    clock: Clock,
) {
    private val jwtProcessor =
        DefaultJWTProcessor<SecurityContext>().apply {
            jwsKeySelector = JWSVerificationKeySelector(JWSAlgorithm.RS256, jwkSource)
            jwtClaimsSetVerifier =
                object : DefaultJWTClaimsVerifier<SecurityContext>(properties.clientId, null, REQUIRED_CLAIMS) {
                    override fun currentTime(): Date = Date.from(clock.instant())
                }
        }

    fun verify(idToken: String): ProviderUserId {
        if (idToken.length > MAX_ID_TOKEN_LENGTH) throw CoreException(ErrorType.INVALID_GOOGLE_ID_TOKEN)

        val claims = process(idToken)
        if (!isIssuedByGoogle(claims) || !isRequestedByUs(claims) || claims.subject.isNullOrBlank()) {
            throw CoreException(ErrorType.INVALID_GOOGLE_ID_TOKEN)
        }
        return ProviderUserId(provider = UserProvider.GOOGLE, value = claims.subject)
    }

    private fun process(idToken: String): JWTClaimsSet =
        try {
            jwtProcessor.process(idToken, null)
        } catch (e: RateLimitReachedException) {
            // 모르는 키 번호를 되풀이해 보내면 난다. KeySourceException 의 하위 타입이라 먼저 잡는다.
            // 그대로 올리면 누구나 운영에 오류 로그를 쏟아 낼 수 있다
            throw CoreException(ErrorType.INVALID_GOOGLE_ID_TOKEN)
        } catch (e: KeySourceException) {
            throw e
        } catch (e: Exception) {
            throw CoreException(ErrorType.INVALID_GOOGLE_ID_TOKEN)
        }

    /** 라이브러리는 발급자를 보지 않는다 */
    private fun isIssuedByGoogle(claims: JWTClaimsSet): Boolean = claims.issuer in GOOGLE_ISSUERS

    /**
     * 요청한 쪽(`azp`)이 적혀 있으면 우리여야 한다. 라이브러리는 보지 않는다.
     *
     * 구글 클라우드의 서비스 계정은 대상(`aud`)을 마음대로 적은 ID 토큰을 받을 수 있어, 대상만 보면 사람이 아닌 계정이 통과한다.
     */
    private fun isRequestedByUs(claims: JWTClaimsSet): Boolean {
        val authorizedParty = claims.getClaim("azp") ?: return true
        return authorizedParty == properties.clientId
    }

    companion object {
        private const val MAX_ID_TOKEN_LENGTH = 4096
        private val GOOGLE_ISSUERS = setOf("accounts.google.com", "https://accounts.google.com")
        private val REQUIRED_CLAIMS = setOf("iss", "sub", "iat", "exp")
    }
}
