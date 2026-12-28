package com.imstargg.api.user.application

import com.imstargg.CoreApiContextTest
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.api.user.GoogleIdTokenFixture.Companion.aGoogleIdToken
import com.imstargg.api.user.domain.UserSessionToken
import com.imstargg.core.enums.user.UserProvider
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.UserEntityFixture.Companion.aUserEntity
import com.imstargg.infrastructure.db.core.test.fixture.UserIdentityEntityFixture.Companion.aUserIdentityEntity
import com.imstargg.infrastructure.db.core.test.fixture.UserSessionEntityFixture.Companion.aUserSessionEntity
import com.imstargg.infrastructure.db.core.user.repository.UserIdentityJpaRepository
import com.imstargg.infrastructure.db.core.user.repository.UserJpaRepository
import com.imstargg.infrastructure.db.core.user.repository.UserSessionJpaRepository
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Duration
import java.time.Instant

class UserServiceTest(
    private val sut: UserService,
    private val userJpaRepository: UserJpaRepository,
    private val userIdentityJpaRepository: UserIdentityJpaRepository,
    private val userSessionJpaRepository: UserSessionJpaRepository,
    private val cleanUp: CleanUp,
) : CoreApiContextTest() {
    private val idToken = aGoogleIdToken().build()

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `첫 로그인에 나이 확인이 없으면 가입시키지 않고 아무것도 저장하지 않는다`() {
        // when
        val ex = catchThrowableOfType(CoreException::class.java) { sut.loginWithGoogle(idToken = idToken, ageConfirmed = false) }

        // then
        assertThat(ex.errorType).isEqualTo(ErrorType.AGE_CONFIRMATION_REQUIRED)
        assertThat(userJpaRepository.count()).isZero()
        assertThat(userIdentityJpaRepository.count()).isZero()
        assertThat(userSessionJpaRepository.count()).isZero()
    }

    @Test
    fun `나이를 확인하면 가입되고 세션이 생긴다`() {
        // when
        val result = sut.loginWithGoogle(idToken = idToken, ageConfirmed = true)

        // then
        val user = userJpaRepository.findAll().single()
        val identity = userIdentityJpaRepository.findAll().single()
        assertThat(identity.user.id).isEqualTo(user.id)
        assertThat(identity.provider).isEqualTo(UserProvider.GOOGLE)
        assertThat(identity.providerUserId).isEqualTo("google-user-1")
        assertThat(result.token.value).matches("[A-Za-z0-9_-]{43}")
        assertThat(userSessionJpaRepository.findAll().single().tokenHash).isEqualTo(result.token.hash())
        assertThat(result.validPeriod).isEqualTo(Duration.ofDays(90))
        assertThat(sut.findUserId(result.token)).isEqualTo(user.id)
    }

    @Test
    fun `이미 가입한 사람은 나이 확인 없이 다시 로그인된다`() {
        // given
        val first = sut.loginWithGoogle(idToken = idToken, ageConfirmed = true)

        // when
        val second = sut.loginWithGoogle(idToken = idToken, ageConfirmed = false)

        // then
        val user = userJpaRepository.findAll().single()
        assertThat(userIdentityJpaRepository.count()).isEqualTo(1)
        assertThat(userSessionJpaRepository.count()).isEqualTo(2)
        assertThat(sut.findUserId(first.token)).isEqualTo(user.id)
        assertThat(sut.findUserId(second.token)).isEqualTo(user.id)
    }

    @Test
    fun `한 사용자에 이어진 로그인 수단이면 어느 것으로 와도 같은 사용자로 로그인된다`() {
        // given
        val user = userJpaRepository.save(aUserEntity().build())
        userIdentityJpaRepository.save(aUserIdentityEntity(user).withProviderUserId("google-user-1").build())
        userIdentityJpaRepository.save(aUserIdentityEntity(user).withProviderUserId("google-user-2").build())

        // when
        val first = sut.loginWithGoogle(idToken = aGoogleIdToken().withSub("google-user-1").build(), ageConfirmed = false)
        val second = sut.loginWithGoogle(idToken = aGoogleIdToken().withSub("google-user-2").build(), ageConfirmed = false)

        // then
        assertThat(sut.findUserId(first.token)).isEqualTo(user.id)
        assertThat(sut.findUserId(second.token)).isEqualTo(user.id)
        assertThat(userJpaRepository.count()).isEqualTo(1)
    }

    @Test
    fun `열한 번째 로그인은 가장 오래된 세션을 지운다`() {
        // given
        val logins = (1..10).map { sut.loginWithGoogle(idToken = idToken, ageConfirmed = true) }

        // when
        val last = sut.loginWithGoogle(idToken = idToken, ageConfirmed = true)

        // then
        assertThat(userSessionJpaRepository.count()).isEqualTo(10)
        assertThat(sut.findUserId(logins.first().token)).isNull()
        assertThat(sut.findUserId(logins[1].token)).isNotNull()
        assertThat(sut.findUserId(last.token)).isNotNull()
    }

    @Test
    fun `끝난 세션은 로그인할 때 지우고, 로그인으로 치지 않는다`() {
        // given
        val expiredToken = UserSessionToken("expired-token")
        val user = userJpaRepository.save(aUserEntity().build())
        userIdentityJpaRepository.save(aUserIdentityEntity(user).withProviderUserId("google-user-1").build())
        userSessionJpaRepository.save(
            aUserSessionEntity(user)
                .withTokenHash(expiredToken.hash())
                .withExpiresAt(Instant.parse("2025-01-01T00:00:00Z"))
                .build(),
        )

        // when
        val expiredUserId = sut.findUserId(expiredToken)
        val login = sut.loginWithGoogle(idToken = idToken, ageConfirmed = false)

        // then
        assertThat(expiredUserId).isNull()
        assertThat(userSessionJpaRepository.findAll().single().tokenHash).isEqualTo(login.token.hash())
    }

    @Test
    fun `로그아웃은 그 세션만 지우고, 모르는 토큰이어도 실패하지 않는다`() {
        // given
        val loggedOut = sut.loginWithGoogle(idToken = idToken, ageConfirmed = true)
        val remaining = sut.loginWithGoogle(idToken = idToken, ageConfirmed = true)

        // when
        sut.logout(loggedOut.token)
        sut.logout(UserSessionToken("unknown-token"))

        // then
        assertThat(sut.findUserId(loggedOut.token)).isNull()
        assertThat(sut.findUserId(remaining.token)).isNotNull()
        assertThat(userSessionJpaRepository.count()).isEqualTo(1)
    }

    @Test
    fun `탈퇴하면 사용자와 로그인 수단과 모든 세션이 지워지고, 다시 로그인하면 새 사용자다`() {
        // given
        val first = sut.loginWithGoogle(idToken = idToken, ageConfirmed = true)
        sut.loginWithGoogle(idToken = idToken, ageConfirmed = true)
        val userId = sut.findUserId(first.token)!!
        userIdentityJpaRepository.save(
            aUserIdentityEntity(userJpaRepository.findAll().single()).withProviderUserId("google-user-2").build(),
        )

        // when
        sut.withdraw(userId)

        // then
        assertThat(userJpaRepository.count()).isZero()
        assertThat(userIdentityJpaRepository.count()).isZero()
        assertThat(userSessionJpaRepository.count()).isZero()
        val again = sut.loginWithGoogle(idToken = idToken, ageConfirmed = true)
        assertThat(sut.findUserId(again.token)).isNotNull().isNotEqualTo(userId)
    }

    @Test
    fun `탈퇴는 다른 사용자의 로그인 수단과 세션을 건드리지 않는다`() {
        // given
        val withdrawn = sut.loginWithGoogle(idToken = idToken, ageConfirmed = true)
        val other = sut.loginWithGoogle(idToken = aGoogleIdToken().withSub("google-user-2").build(), ageConfirmed = true)

        // when
        sut.withdraw(sut.findUserId(withdrawn.token)!!)

        // then
        assertThat(sut.findUserId(other.token)).isNotNull()
        assertThat(userIdentityJpaRepository.findAll().single().providerUserId).isEqualTo("google-user-2")
    }

    @Test
    fun `이미 탈퇴한 사용자를 다시 탈퇴시켜도 실패하지 않는다`() {
        // given
        val login = sut.loginWithGoogle(idToken = idToken, ageConfirmed = true)
        val userId = sut.findUserId(login.token)!!
        sut.withdraw(userId)

        // when
        sut.withdraw(userId)

        // then
        assertThat(userJpaRepository.count()).isZero()
    }
}
