package com.imstargg.api.user.implement

import com.imstargg.api.user.domain.UserSessionToken
import org.springframework.stereotype.Component
import java.security.SecureRandom
import java.util.Base64

@Component
class UserSessionTokenGenerator {
    private val random = SecureRandom()

    fun generate(): UserSessionToken {
        val bytes = ByteArray(TOKEN_BYTES).also(random::nextBytes)
        return UserSessionToken(Base64.getUrlEncoder().withoutPadding().encodeToString(bytes))
    }

    companion object {
        private const val TOKEN_BYTES = 32
    }
}
