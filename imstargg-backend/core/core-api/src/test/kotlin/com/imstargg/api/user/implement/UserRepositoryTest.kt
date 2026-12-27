package com.imstargg.api.user.implement

import com.imstargg.CoreApiContextTest
import com.imstargg.api.user.domain.ProviderUserId
import com.imstargg.api.user.domain.UserSessionToken
import com.imstargg.core.enums.user.UserProvider
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.UserEntityFixture.Companion.aUserEntity
import com.imstargg.infrastructure.db.core.user.UserEntity
import com.imstargg.infrastructure.db.core.user.repository.UserJpaRepository
import com.imstargg.infrastructure.db.core.user.repository.UserSessionJpaRepository
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.TransactionDefinition
import org.springframework.transaction.support.TransactionTemplate
import java.time.Duration
import java.time.Instant

class UserRepositoryTest(
    private val userJpaRepository: UserJpaRepository,
    private val userSessionJpaRepository: UserSessionJpaRepository,
    private val transactionManager: PlatformTransactionManager,
    private val cleanUp: CleanUp,
) : CoreApiContextTest() {
    private val providerUserId = ProviderUserId(UserProvider.GOOGLE, "google-user-1")
    private val token = UserSessionToken("token")
    private val now = Instant.parse("2026-12-27T00:00:00Z")

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `첫 로그인이 겹쳐 유니크 인덱스에 걸리면 이미 있는 사용자로 로그인된다`() {
        // given
        val sut = userRepository(RacingUserJpaRepository(userJpaRepository, ::signUpInOtherTransaction))

        // when
        val result = sut.login(providerUserId = providerUserId, ageConfirmed = true, token = token, now = now)

        // then
        assertThat(userJpaRepository.count()).isEqualTo(1)
        assertThat(userSessionJpaRepository.findAll().single().tokenHash).isEqualTo(result.token.hash())
    }

    @Test
    fun `세션은 로그인하고 정한 기간이 지난 시각부터 끝난 것이다`() {
        // given
        val sut = userRepository(userJpaRepository)
        sut.login(providerUserId = providerUserId, ageConfirmed = true, token = token, now = now)
        val expiresAt = now.plus(Duration.ofDays(180))

        // when
        val beforeExpiry = sut.findUserId(token, expiresAt.minusSeconds(1))
        val atExpiry = sut.findUserId(token, expiresAt)

        // then
        assertThat(beforeExpiry).isEqualTo(userJpaRepository.findAll().single().id)
        assertThat(atExpiry).isNull()
    }

    private fun userRepository(userJpaRepository: UserJpaRepository) =
        UserRepository(
            userJpaRepository = userJpaRepository,
            userSessionJpaRepository = userSessionJpaRepository,
            properties = UserSessionProperties(),
            transactionManager = transactionManager,
        )

    private fun signUpInOtherTransaction() {
        TransactionTemplate(transactionManager)
            .apply { propagationBehavior = TransactionDefinition.PROPAGATION_REQUIRES_NEW }
            .executeWithoutResult {
                userJpaRepository.save(aUserEntity().withProviderUserId(providerUserId.value).build())
            }
    }

    /** 첫 조회 때만 다른 트랜잭션이 먼저 가입을 끝내게 해, 경합을 늘 같은 순서로 만든다 */
    private class RacingUserJpaRepository(
        private val delegate: UserJpaRepository,
        private val beforeFirstFind: () -> Unit,
    ) : UserJpaRepository by delegate {
        private var first = true

        override fun findWithLockByProviderAndProviderUserId(
            provider: UserProvider,
            providerUserId: String,
        ): UserEntity? {
            if (!first) return delegate.findWithLockByProviderAndProviderUserId(provider, providerUserId)
            first = false
            beforeFirstFind()
            return null
        }
    }
}
