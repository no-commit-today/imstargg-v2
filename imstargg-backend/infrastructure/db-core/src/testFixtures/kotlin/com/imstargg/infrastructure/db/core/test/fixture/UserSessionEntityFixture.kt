package com.imstargg.infrastructure.db.core.test.fixture

import com.imstargg.infrastructure.db.core.user.UserEntity
import com.imstargg.infrastructure.db.core.user.UserSessionEntity
import java.time.Instant

class UserSessionEntityFixture(
    private val user: UserEntity,
) {
    private var tokenHash: String = "a".repeat(64)
    private var expiresAt: Instant = Instant.parse("2100-01-01T00:00:00Z")

    companion object {
        fun aUserSessionEntity(user: UserEntity) = UserSessionEntityFixture(user)
    }

    fun withTokenHash(value: String) = apply { tokenHash = value }

    fun withExpiresAt(value: Instant) = apply { expiresAt = value }

    fun build() =
        UserSessionEntity(
            user = user,
            tokenHash = tokenHash,
            expiresAt = expiresAt,
        )
}
