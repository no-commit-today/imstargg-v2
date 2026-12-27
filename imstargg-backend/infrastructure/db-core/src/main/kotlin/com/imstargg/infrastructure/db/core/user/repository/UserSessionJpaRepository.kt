package com.imstargg.infrastructure.db.core.user.repository

import com.imstargg.infrastructure.db.core.user.UserSessionEntity
import org.springframework.data.jpa.repository.JpaRepository

interface UserSessionJpaRepository :
    JpaRepository<UserSessionEntity, Long>,
    UserSessionJpaRepositoryCustom {
    fun findByTokenHash(tokenHash: String): UserSessionEntity?

    fun findAllByUserId(userId: Long): List<UserSessionEntity>
}
