package com.imstargg.api.user

import com.nimbusds.jose.jwk.JWKSet
import com.nimbusds.jose.jwk.source.ImmutableJWKSet
import com.nimbusds.jose.jwk.source.JWKSource
import com.nimbusds.jose.proc.SecurityContext
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Primary

/** 구글 공개키 대신 [GoogleIdTokenFixture.KEY] 의 공개키를 준다. 이 키로 서명한 토큰을 앱이 받아들인다 */
@TestConfiguration
class TestGoogleJwkConfig {
    @Bean
    @Primary
    fun testGoogleJwkSource(): JWKSource<SecurityContext> = ImmutableJWKSet(JWKSet(GoogleIdTokenFixture.KEY.toPublicJWK()))
}
