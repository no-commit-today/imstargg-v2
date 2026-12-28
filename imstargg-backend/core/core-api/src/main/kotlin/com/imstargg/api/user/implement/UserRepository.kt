package com.imstargg.api.user.implement

import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.api.user.domain.ProviderUserId
import com.imstargg.api.user.domain.UserLogin
import com.imstargg.api.user.domain.UserSession
import com.imstargg.api.user.domain.UserSessionToken
import com.imstargg.api.user.domain.UserSessions
import com.imstargg.infrastructure.db.core.user.UserEntity
import com.imstargg.infrastructure.db.core.user.UserIdentityEntity
import com.imstargg.infrastructure.db.core.user.UserSessionEntity
import com.imstargg.infrastructure.db.core.user.repository.UserIdentityJpaRepository
import com.imstargg.infrastructure.db.core.user.repository.UserJpaRepository
import com.imstargg.infrastructure.db.core.user.repository.UserSessionJpaRepository
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.stereotype.Repository
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.annotation.Transactional
import org.springframework.transaction.support.TransactionTemplate
import java.time.Instant

/**
 * 로그인과 탈퇴는 사용자 행을 먼저 잠근다. 둘이 겹쳐도 차례로 끝나 지운 사용자의 세션이 남지 않는다.
 *
 * 세션은 ID 로 한 번에 지운다. 엔티티를 하나씩 지우면 겹친 요청이 먼저 지운 행에서 예외가 난다.
 */
@Repository
class UserRepository(
    private val userJpaRepository: UserJpaRepository,
    private val userIdentityJpaRepository: UserIdentityJpaRepository,
    private val userSessionJpaRepository: UserSessionJpaRepository,
    private val properties: UserSessionProperties,
    transactionManager: PlatformTransactionManager,
) {
    private val transactionTemplate = TransactionTemplate(transactionManager)

    /**
     * 사용자를 찾아 [token] 의 세션을 만든다. 처음 온 사용자는 가입시킨다. 이때 [ageConfirmed] 가 false 면
     * [ErrorType.AGE_CONFIRMATION_REQUIRED] 로 끝내고 아무것도 저장하지 않는다.
     *
     * 같은 사람의 첫 로그인이 겹치면 유니크 인덱스가 하나를 막는다. 막힌 쪽은 새 트랜잭션에서 한 번만 다시 해,
     * 이미 만들어진 사용자로 로그인된다. 부르는 쪽에 트랜잭션이 있으면 재시도도 이미 실패한 그 트랜잭션에서
     * 돌아 듣지 않으므로, 트랜잭션 안에서 부르지 않는다.
     */
    fun login(
        providerUserId: ProviderUserId,
        ageConfirmed: Boolean,
        token: UserSessionToken,
        now: Instant,
    ): UserLogin {
        val attempt = {
            transactionTemplate.executeWithoutResult {
                val user = findWithLock(providerUserId) ?: signUp(providerUserId, ageConfirmed)
                deleteSessionsBeforeLogin(user, now)
                userSessionJpaRepository.save(
                    UserSessionEntity(user = user, tokenHash = token.hash(), expiresAt = now.plus(properties.validPeriod)),
                )
            }
        }
        try {
            attempt()
        } catch (e: DataIntegrityViolationException) {
            attempt()
        }
        return UserLogin(token = token, validPeriod = properties.validPeriod)
    }

    /** 모르는 토큰이거나, 끝난 세션이거나, 사용자가 없으면 null */
    @Transactional(readOnly = true)
    fun findUserId(
        token: UserSessionToken,
        now: Instant,
    ): Long? {
        val entity = userSessionJpaRepository.findWithUserByTokenHash(token.hash()) ?: return null
        return if (toUserSession(entity).isExpired(now)) null else entity.user.id
    }

    /**
     * 연장할 때가 된 세션의 만료를 늦춘다. 아직 때가 아니거나, 모르는 토큰이거나, 끝난 세션이면 null.
     *
     * 때가 됐을 때만 세션 행을 잠근다. 그 사이 로그아웃이나 탈퇴가 먼저 지웠으면 되살리지 않는다.
     */
    @Transactional
    fun extendSession(
        token: UserSessionToken,
        now: Instant,
    ): UserLogin? {
        val session = userSessionJpaRepository.findByTokenHash(token.hash())?.let(::toUserSession) ?: return null
        if (!session.canExtend(now = now, validPeriod = properties.validPeriod)) return null
        val entity = userSessionJpaRepository.findWithLockById(session.id) ?: return null
        entity.extend(session.extend(now = now, validPeriod = properties.validPeriod).expiresAt)
        return UserLogin(token = token, validPeriod = properties.validPeriod)
    }

    @Transactional
    fun deleteSession(token: UserSessionToken) {
        val entity = userSessionJpaRepository.findByTokenHash(token.hash()) ?: return
        userSessionJpaRepository.deleteAllByIdInBatch(listOf(entity.id!!))
    }

    /** 이미 지워진 사용자면 아무것도 하지 않는다 */
    @Transactional
    fun withdraw(userId: Long) {
        userJpaRepository.findWithLockById(userId) ?: return
        userSessionJpaRepository.deleteAllByIdInBatch(userSessionJpaRepository.findAllByUserId(userId).map { it.id!! })
        userIdentityJpaRepository.deleteAllByIdInBatch(userIdentityJpaRepository.findAllByUserId(userId).map { it.id!! })
        userJpaRepository.deleteAllByIdInBatch(listOf(userId))
    }

    /** 처음 온 사용자면 null. 로그인 수단을 찾고 잠그는 사이에 탈퇴한 사용자도 처음 온 것으로 본다 */
    private fun findWithLock(providerUserId: ProviderUserId): UserEntity? {
        val identity =
            userIdentityJpaRepository.findByProviderAndProviderUserId(providerUserId.provider, providerUserId.value) ?: return null
        return userJpaRepository.findWithLockById(identity.user.id!!)
    }

    private fun signUp(
        providerUserId: ProviderUserId,
        ageConfirmed: Boolean,
    ): UserEntity {
        if (!ageConfirmed) throw CoreException(ErrorType.AGE_CONFIRMATION_REQUIRED)
        val user = userJpaRepository.save(UserEntity())
        userIdentityJpaRepository.save(
            UserIdentityEntity(user = user, provider = providerUserId.provider, providerUserId = providerUserId.value),
        )
        return user
    }

    private fun deleteSessionsBeforeLogin(
        user: UserEntity,
        now: Instant,
    ) {
        val sessions = UserSessions(userSessionJpaRepository.findAllByUserId(user.id!!).map(::toUserSession))
        userSessionJpaRepository.deleteAllByIdInBatch(sessions.findAllDeletable(now, properties.cap).map { it.id })
    }

    private fun toUserSession(entity: UserSessionEntity): UserSession = UserSession(id = entity.id!!, expiresAt = entity.expiresAt)
}
