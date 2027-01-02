package com.imstargg.api.user.implement

import com.imstargg.CoreApiContextTest
import com.imstargg.api.user.domain.ProviderUserId
import com.imstargg.api.user.domain.UserLogin
import com.imstargg.api.user.domain.UserSessionToken
import com.imstargg.core.enums.user.UserProvider
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.UserEntityFixture.Companion.aUserEntity
import com.imstargg.infrastructure.db.core.test.fixture.UserIdentityEntityFixture.Companion.aUserIdentityEntity
import com.imstargg.infrastructure.db.core.user.UserIdentityEntity
import com.imstargg.infrastructure.db.core.user.UserSessionEntity
import com.imstargg.infrastructure.db.core.user.repository.UserIdentityJpaRepository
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
    private val userIdentityJpaRepository: UserIdentityJpaRepository,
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
        val sut =
            userRepository(
                userIdentityJpaRepository = SignUpRacingRepository(userIdentityJpaRepository, ::signUpInOtherTransaction),
            )

        // when
        val result = sut.login(providerUserId = providerUserId, ageConfirmed = true, token = token, now = now)

        // then
        assertThat(userJpaRepository.count()).isEqualTo(1)
        assertThat(userSessionJpaRepository.findAll().single().tokenHash).isEqualTo(result.token.hash())
        assertThat(sut.findUserId(token, now)).isEqualTo(userJpaRepository.findAll().single().id)
    }

    @Test
    fun `로그인과 탈퇴가 겹쳐 사용자가 먼저 지워지면 새 사용자로 가입된다`() {
        // given
        userRepository().login(providerUserId = providerUserId, ageConfirmed = true, token = UserSessionToken("before"), now = now)
        val withdrawn = userJpaRepository.findAll().single()
        val sut =
            userRepository(
                userIdentityJpaRepository =
                    WithdrawalRacingRepository(userIdentityJpaRepository) {
                        inOtherTransaction { userRepository().withdraw(withdrawn.id!!) }
                    },
            )

        // when
        sut.login(providerUserId = providerUserId, ageConfirmed = true, token = token, now = now)

        // then
        val user = userJpaRepository.findAll().single()
        val identity = userIdentityJpaRepository.findAll().single()
        assertThat(user.id).isNotEqualTo(withdrawn.id)
        assertThat(identity.user.id).isEqualTo(user.id)
        assertThat(userSessionJpaRepository.findAll().single().tokenHash).isEqualTo(token.hash())
    }

    @Test
    fun `세션은 로그인하고 정한 기간이 지난 시각부터 끝난 것이다`() {
        // given
        val sut = userRepository()
        sut.login(providerUserId = providerUserId, ageConfirmed = true, token = token, now = now)
        val expiresAt = now.plus(Duration.ofDays(90))

        // when
        val beforeExpiry = sut.findUserId(token, expiresAt.minusSeconds(1))
        val atExpiry = sut.findUserId(token, expiresAt)

        // then
        assertThat(beforeExpiry).isEqualTo(userJpaRepository.findAll().single().id)
        assertThat(atExpiry).isNull()
    }

    @Test
    fun `연장하면 같은 토큰으로 그때부터 정한 기간을 더 쓴다`() {
        // given
        val sut = userRepository()
        sut.login(providerUserId = providerUserId, ageConfirmed = true, token = token, now = now)
        val extendedAt = now.plus(Duration.ofDays(60))
        val expiresAt = extendedAt.plus(Duration.ofDays(90))

        // when
        val result = extendSession(sut, extendedAt)

        // then
        assertThat(result).isEqualTo(UserLogin(token = token, validPeriod = Duration.ofDays(90)))
        assertThat(sut.findUserId(token, expiresAt.minusSeconds(1))).isNotNull()
        assertThat(sut.findUserId(token, expiresAt)).isNull()
    }

    @Test
    fun `하루 안에 다시 연장하면 아무것도 하지 않는다`() {
        // given
        val sut = userRepository()
        sut.login(providerUserId = providerUserId, ageConfirmed = true, token = token, now = now)

        // when
        val result = extendSession(sut, now.plus(Duration.ofHours(23)))

        // then
        assertThat(result).isNull()
        assertThat(userSessionJpaRepository.findAll().single().expiresAt).isEqualTo(now.plus(Duration.ofDays(90)))
    }

    @Test
    fun `모르는 토큰이나 끝난 세션은 연장하지 않는다`() {
        // given
        val sut = userRepository()
        sut.login(providerUserId = providerUserId, ageConfirmed = true, token = token, now = now)

        // when
        val unknown = sut.extendSession(UserSessionToken("unknown-token"), now.plus(Duration.ofDays(1)))
        val expired = extendSession(sut, now.plus(Duration.ofDays(90)))

        // then
        assertThat(unknown).isNull()
        assertThat(expired).isNull()
    }

    @Test
    fun `연장과 로그아웃이 겹쳐 세션이 먼저 지워지면 되살리지 않고 예외 없이 끝난다`() {
        // given
        val sut =
            userRepository(
                userSessionJpaRepository =
                    RacingUserSessionJpaRepository(userSessionJpaRepository, ::deleteSessionInOtherTransaction),
            )
        sut.login(providerUserId = providerUserId, ageConfirmed = true, token = token, now = now)

        // when
        val result = extendSession(sut, now.plus(Duration.ofDays(1)))

        // then
        assertThat(result).isNull()
        assertThat(userSessionJpaRepository.count()).isZero()
    }

    @Test
    fun `로그아웃이 겹쳐 세션이 먼저 지워져도 예외 없이 끝난다`() {
        // given
        val sut =
            userRepository(
                userSessionJpaRepository =
                    RacingUserSessionJpaRepository(userSessionJpaRepository, ::deleteSessionInOtherTransaction),
            )
        sut.login(providerUserId = providerUserId, ageConfirmed = true, token = token, now = now)

        // when
        // 직접 만든 sut 에는 @Transactional 이 걸리지 않아, 찾기와 지우기를 한 트랜잭션으로 묶어 준다
        TransactionTemplate(transactionManager).executeWithoutResult { sut.deleteSession(token) }

        // then
        assertThat(userSessionJpaRepository.count()).isZero()
    }

    /** 직접 만든 sut 에는 @Transactional 이 걸리지 않아, 찾기와 고치기를 한 트랜잭션으로 묶어 준다 */
    private fun extendSession(
        sut: UserRepository,
        now: Instant,
    ): UserLogin? = TransactionTemplate(transactionManager).execute { sut.extendSession(token, now) }

    private fun userRepository(
        userIdentityJpaRepository: UserIdentityJpaRepository = this.userIdentityJpaRepository,
        userSessionJpaRepository: UserSessionJpaRepository = this.userSessionJpaRepository,
    ) = UserRepository(
        userJpaRepository = userJpaRepository,
        userIdentityJpaRepository = userIdentityJpaRepository,
        userSessionJpaRepository = userSessionJpaRepository,
        properties = UserSessionProperties(),
        transactionManager = transactionManager,
    )

    private fun signUpInOtherTransaction() {
        inOtherTransaction {
            val user = userJpaRepository.save(aUserEntity().build())
            userIdentityJpaRepository.save(aUserIdentityEntity(user).withProviderUserId(providerUserId.value).build())
        }
    }

    private fun deleteSessionInOtherTransaction() {
        inOtherTransaction { userSessionJpaRepository.deleteAllInBatch() }
    }

    private fun inOtherTransaction(action: () -> Unit) {
        TransactionTemplate(transactionManager)
            .apply { propagationBehavior = TransactionDefinition.PROPAGATION_REQUIRES_NEW }
            .executeWithoutResult { action() }
    }

    /** 첫 조회 때만 다른 트랜잭션이 먼저 가입을 끝내게 해, 경합을 늘 같은 순서로 만든다 */
    private class SignUpRacingRepository(
        private val delegate: UserIdentityJpaRepository,
        private val beforeFirstFind: () -> Unit,
    ) : UserIdentityJpaRepository by delegate {
        private var first = true

        override fun findByProviderAndProviderUserId(
            provider: UserProvider,
            providerUserId: String,
        ): UserIdentityEntity? {
            if (!first) return delegate.findByProviderAndProviderUserId(provider, providerUserId)
            first = false
            beforeFirstFind()
            return null
        }
    }

    /** 로그인 수단을 찾은 직후에 다른 트랜잭션이 탈퇴를 끝내게 해, 겹친 탈퇴를 늘 같은 순서로 만든다 */
    private class WithdrawalRacingRepository(
        private val delegate: UserIdentityJpaRepository,
        private val afterFind: () -> Unit,
    ) : UserIdentityJpaRepository by delegate {
        override fun findByProviderAndProviderUserId(
            provider: UserProvider,
            providerUserId: String,
        ): UserIdentityEntity? = delegate.findByProviderAndProviderUserId(provider, providerUserId).also { afterFind() }
    }

    /** 세션을 찾은 직후에 다른 트랜잭션이 그 행을 지우게 해, 겹친 로그아웃을 늘 같은 순서로 만든다 */
    private class RacingUserSessionJpaRepository(
        private val delegate: UserSessionJpaRepository,
        private val afterFind: () -> Unit,
    ) : UserSessionJpaRepository by delegate {
        override fun findByTokenHash(tokenHash: String): UserSessionEntity? = delegate.findByTokenHash(tokenHash).also { afterFind() }
    }
}
