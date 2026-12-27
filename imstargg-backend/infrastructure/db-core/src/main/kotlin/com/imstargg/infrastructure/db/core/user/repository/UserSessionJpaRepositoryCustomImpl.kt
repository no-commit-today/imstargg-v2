package com.imstargg.infrastructure.db.core.user.repository

import com.imstargg.infrastructure.db.core.user.QUserEntity.Companion.userEntity
import com.imstargg.infrastructure.db.core.user.QUserSessionEntity.Companion.userSessionEntity
import com.imstargg.infrastructure.db.core.user.UserSessionEntity
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManager

internal class UserSessionJpaRepositoryCustomImpl(
    entityManager: EntityManager,
) : UserSessionJpaRepositoryCustom {
    private val queryFactory = JPAQueryFactory(entityManager)

    override fun findWithUserByTokenHash(tokenHash: String): UserSessionEntity? =
        queryFactory
            .selectFrom(userSessionEntity)
            .innerJoin(userSessionEntity.user, userEntity)
            .fetchJoin()
            .where(userSessionEntity.tokenHash.eq(tokenHash))
            .fetchOne()
}
