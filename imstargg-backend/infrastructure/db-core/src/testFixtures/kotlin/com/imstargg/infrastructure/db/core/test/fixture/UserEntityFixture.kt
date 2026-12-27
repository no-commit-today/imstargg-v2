package com.imstargg.infrastructure.db.core.test.fixture

import com.imstargg.core.enums.user.UserProvider
import com.imstargg.infrastructure.db.core.user.UserEntity

class UserEntityFixture {
    private var providerUserId: String = "google-user-1"

    companion object {
        fun aUserEntity() = UserEntityFixture()
    }

    fun withProviderUserId(value: String) = apply { providerUserId = value }

    fun build() =
        UserEntity(
            provider = UserProvider.GOOGLE,
            providerUserId = providerUserId,
        )
}
