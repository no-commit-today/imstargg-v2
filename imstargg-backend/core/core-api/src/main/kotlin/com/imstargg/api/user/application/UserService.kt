package com.imstargg.api.user.application

import com.imstargg.api.user.domain.UserLogin
import com.imstargg.api.user.domain.UserSessionToken
import com.imstargg.api.user.implement.GoogleLoginVerifier
import com.imstargg.api.user.implement.UserRepository
import com.imstargg.api.user.implement.UserSessionTokenGenerator
import org.springframework.stereotype.Service
import java.time.Clock

@Service
class UserService(
    private val googleLoginVerifier: GoogleLoginVerifier,
    private val userSessionTokenGenerator: UserSessionTokenGenerator,
    private val userRepository: UserRepository,
    private val clock: Clock,
) {
    /** 처음 온 사용자는 가입까지 한다. [ageConfirmed] 는 만 14세 이상임을 확인했다는 뜻이고, 이미 가입한 사용자에게는 보지 않는다 */
    fun loginWithGoogle(
        idToken: String,
        ageConfirmed: Boolean,
    ): UserLogin {
        // 구글 공개키를 받으러 나갈 수 있어 DB 를 쓰기 전에 끝낸다
        val providerUserId = googleLoginVerifier.verify(idToken)
        return userRepository.login(
            providerUserId = providerUserId,
            ageConfirmed = ageConfirmed,
            token = userSessionTokenGenerator.generate(),
            now = clock.instant(),
        )
    }

    /** 모르는 토큰이어도 실패하지 않는다 */
    fun logout(token: UserSessionToken) {
        userRepository.deleteSession(token)
    }

    /** 로그인한 사용자의 ID. 로그인으로 볼 수 없으면 까닭을 가리지 않고 null */
    fun findUserId(token: UserSessionToken): Long? = userRepository.findUserId(token, clock.instant())

    /** 쓰고 있는 세션의 만료를 늦춘다. 늦췄으면 다시 줄 세션을, 아직 때가 아니면 null */
    fun extendSession(token: UserSessionToken): UserLogin? = userRepository.extendSession(token, clock.instant())

    fun withdraw(userId: Long) {
        userRepository.withdraw(userId)
    }
}
