package com.imstargg.api.user

import com.nimbusds.jose.JOSEObjectType
import com.nimbusds.jose.JWSAlgorithm
import com.nimbusds.jose.JWSHeader
import com.nimbusds.jose.crypto.RSASSASigner
import com.nimbusds.jose.jwk.RSAKey
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator
import com.nimbusds.jwt.JWTClaimsSet
import com.nimbusds.jwt.SignedJWT
import java.time.Duration
import java.time.Instant
import java.util.Date

class GoogleIdTokenFixture {
    private var sub: String? = "google-user-1"
    private var issuer: String? = "https://accounts.google.com"
    private var audience: String? = CLIENT_ID
    private var authorizedParty: String? = CLIENT_ID
    private var issuedAt: Instant? = Instant.now()
    private var expiresAt: Instant? = Instant.now().plus(Duration.ofHours(1))
    private var key: RSAKey = KEY
    private var algorithm: JWSAlgorithm = JWSAlgorithm.RS256

    companion object {
        const val CLIENT_ID = "test-client-id.apps.googleusercontent.com"
        val KEY: RSAKey = RSAKeyGenerator(2048).keyID("test-key").generate()

        fun aGoogleIdToken() = GoogleIdTokenFixture()
    }

    fun withSub(value: String?) = apply { sub = value }

    fun withIssuer(value: String?) = apply { issuer = value }

    fun withAudience(value: String?) = apply { audience = value }

    fun withAuthorizedParty(value: String?) = apply { authorizedParty = value }

    fun withIssuedAt(value: Instant?) = apply { issuedAt = value }

    fun withExpiresAt(value: Instant?) = apply { expiresAt = value }

    fun withKey(value: RSAKey) = apply { key = value }

    fun withAlgorithm(value: JWSAlgorithm) = apply { algorithm = value }

    fun build(): String {
        val header =
            JWSHeader
                .Builder(algorithm)
                .type(JOSEObjectType.JWT)
                .keyID(key.keyID)
                .build()
        // 값이 null 인 항목은 토큰에 실리지 않는다
        val claims =
            JWTClaimsSet
                .Builder()
                .subject(sub)
                .issuer(issuer)
                .audience(audience)
                .claim("azp", authorizedParty)
                .issueTime(issuedAt?.let(Date::from))
                .expirationTime(expiresAt?.let(Date::from))
                .build()
        return SignedJWT(header, claims).apply { sign(RSASSASigner(key)) }.serialize()
    }
}
