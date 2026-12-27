package com.imstargg.infrastructure.db.core.user.repository

import com.imstargg.infrastructure.db.core.user.UserSessionEntity
import jakarta.persistence.LockModeType
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Lock

interface UserSessionJpaRepository :
    JpaRepository<UserSessionEntity, Long>,
    UserSessionJpaRepositoryCustom {
    fun findByTokenHash(tokenHash: String): UserSessionEntity?

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    fun findWithLockById(id: Long): UserSessionEntity?

    fun findAllByUserId(userId: Long): List<UserSessionEntity>
}
