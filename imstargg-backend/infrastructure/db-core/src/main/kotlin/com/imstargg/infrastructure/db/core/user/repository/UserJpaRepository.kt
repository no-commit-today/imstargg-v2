package com.imstargg.infrastructure.db.core.user.repository

import com.imstargg.core.enums.user.UserProvider
import com.imstargg.infrastructure.db.core.user.UserEntity
import jakarta.persistence.LockModeType
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Lock

interface UserJpaRepository : JpaRepository<UserEntity, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    fun findWithLockByProviderAndProviderUserId(
        provider: UserProvider,
        providerUserId: String,
    ): UserEntity?

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    fun findWithLockById(id: Long): UserEntity?
}
