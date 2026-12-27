package com.imstargg.api.user.implement

import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.api.user.GoogleIdTokenFixture
import com.imstargg.api.user.GoogleIdTokenFixture.Companion.aGoogleIdToken
import com.imstargg.api.user.domain.ProviderUserId
import com.imstargg.core.enums.user.UserProvider
import com.nimbusds.jose.JWSAlgorithm
import com.nimbusds.jose.KeySourceException
import com.nimbusds.jose.jwk.JWKSet
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator
import com.nimbusds.jose.jwk.source.ImmutableJWKSet
import com.nimbusds.jose.jwk.source.JWKSetRetrievalException
import com.nimbusds.jose.jwk.source.RateLimitReachedException
import com.nimbusds.jose.proc.SecurityContext
import com.nimbusds.jose.util.Base64URL
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.Arguments
import org.junit.jupiter.params.provider.Arguments.arguments
import org.junit.jupiter.params.provider.MethodSource
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset

class GoogleLoginVerifierTest {
    private val properties = GoogleLoginProperties(clientId = GoogleIdTokenFixture.CLIENT_ID)
    private val clock = Clock.fixed(NOW, ZoneOffset.UTC)
    private val sut =
        GoogleLoginVerifier(
            jwkSource = ImmutableJWKSet<SecurityContext>(JWKSet(GoogleIdTokenFixture.KEY.toPublicJWK())),
            properties = properties,
            clock = clock,
        )

    @ParameterizedTest(name = "{0}")
    @MethodSource("validTokens")
    fun `올바른 토큰이면 구글 사용자의 식별자를 돌려준다`(
        name: String,
        idToken: String,
    ) {
        // when
        val result = sut.verify(idToken)

        // then
        assertThat(result).isEqualTo(ProviderUserId(UserProvider.GOOGLE, "google-user-1"))
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("invalidTokens")
    fun `잘못된 토큰은 INVALID_GOOGLE_ID_TOKEN 이다`(
        name: String,
        idToken: String,
    ) {
        // when
        val ex = catchThrowableOfType(CoreException::class.java) { sut.verify(idToken) }

        // then
        assertThat(ex.errorType).isEqualTo(ErrorType.INVALID_GOOGLE_ID_TOKEN)
        assertThat(ex.message).doesNotContain(idToken)
    }

    @Test
    fun `모르는 키 번호를 되풀이해 라이브러리가 공개키 요청을 멈춰도 INVALID_GOOGLE_ID_TOKEN 이다`() {
        // given
        val sut =
            GoogleLoginVerifier(
                jwkSource = { _, _ -> throw RateLimitReachedException() },
                properties = properties,
                clock = clock,
            )

        // when
        val ex = catchThrowableOfType(CoreException::class.java) { sut.verify(aTokenAtNow().build()) }

        // then
        assertThat(ex.errorType).isEqualTo(ErrorType.INVALID_GOOGLE_ID_TOKEN)
    }

    @Test
    fun `공개키를 받지 못하면 그 예외를 그대로 올린다`() {
        // given
        val sut =
            GoogleLoginVerifier(
                jwkSource = { _, _ -> throw JWKSetRetrievalException("down", null) },
                properties = properties,
                clock = clock,
            )

        // when & then
        assertThatThrownBy { sut.verify(aTokenAtNow().build()) }.isInstanceOf(KeySourceException::class.java)
    }

    companion object {
        // 실제 시각과 멀리 둔다. 주입한 Clock 을 쓰지 않으면 올바른 토큰도 만료로 거절된다
        private val NOW: Instant = Instant.parse("2025-08-01T00:00:00Z")

        private fun aTokenAtNow() = aGoogleIdToken().withIssuedAt(NOW).withExpiresAt(NOW.plus(Duration.ofHours(1)))

        @JvmStatic
        fun validTokens(): List<Arguments> =
            listOf(
                arguments("기본 토큰", aTokenAtNow().build()),
                arguments("https:// 가 없는 발급자", aTokenAtNow().withIssuer("accounts.google.com").build()),
                arguments("azp 가 없음", aTokenAtNow().withAuthorizedParty(null).build()),
                arguments("시계 오차 1분 안의 만료", aTokenAtNow().withExpiresAt(NOW.minusSeconds(30)).build()),
            )

        @JvmStatic
        fun invalidTokens(): List<Arguments> {
            val otherKey = RSAKeyGenerator(2048).keyID(GoogleIdTokenFixture.KEY.keyID).generate()
            val (_, payload, signature) = aTokenAtNow().build().split(".")
            val es256Header = Base64URL.encode("""{"alg":"ES256","kid":"test-key"}""")
            val noneHeader = Base64URL.encode("""{"alg":"none"}""")
            return listOf(
                arguments("다른 키의 서명", aTokenAtNow().withKey(otherKey).build()),
                arguments("다른 aud", aTokenAtNow().withAudience("other-client-id.apps.googleusercontent.com").build()),
                arguments("다른 발급자", aTokenAtNow().withIssuer("https://evil.example").build()),
                arguments("다른 azp", aTokenAtNow().withAuthorizedParty("112010400000000710080").build()),
                arguments("시계 오차를 넘긴 만료", aTokenAtNow().withExpiresAt(NOW.minus(Duration.ofMinutes(2))).build()),
                arguments("exp 가 없음", aTokenAtNow().withExpiresAt(null).build()),
                arguments("iat 가 없음", aTokenAtNow().withIssuedAt(null).build()),
                arguments("sub 가 없음", aTokenAtNow().withSub(null).build()),
                arguments("sub 가 빈 글자", aTokenAtNow().withSub("").build()),
                arguments("헤더의 alg 를 ES256 으로 바꿈", "$es256Header.$payload.$signature"),
                arguments("같은 키로 서명한 RS512", aTokenAtNow().withAlgorithm(JWSAlgorithm.RS512).build()),
                arguments("alg 가 none 이고 서명이 없음", "$noneHeader.$payload."),
                arguments("점이 없는 글자", "abc"),
                arguments("읽을 수 없는 세 조각", "a.b.c"),
                arguments("점뿐", ".."),
                arguments("4096자를 넘는 글자", "a".repeat(4097)),
                arguments("서명이 맞아도 4096자를 넘는 토큰", aTokenAtNow().withSub("1".repeat(4096)).build()),
            )
        }
    }
}
