package com.imstargg.infrastructure.db.core.user.repository

import com.imstargg.core.enums.user.UserProvider
import com.imstargg.infrastructure.db.core.user.UserIdentityEntity
import org.springframework.data.jpa.repository.JpaRepository

interface UserIdentityJpaRepository : JpaRepository<UserIdentityEntity, Long> {
    fun findByProviderAndProviderUserId(
        provider: UserProvider,
        providerUserId: String,
    ): UserIdentityEntity?

    fun findAllByUserId(userId: Long): List<UserIdentityEntity>
}
