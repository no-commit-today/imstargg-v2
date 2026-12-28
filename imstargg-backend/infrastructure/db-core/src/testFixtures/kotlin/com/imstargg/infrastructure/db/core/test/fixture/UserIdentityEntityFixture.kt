package com.imstargg.infrastructure.db.core.test.fixture

import com.imstargg.core.enums.user.UserProvider
import com.imstargg.infrastructure.db.core.user.UserEntity
import com.imstargg.infrastructure.db.core.user.UserIdentityEntity

class UserIdentityEntityFixture(
    private val user: UserEntity,
) {
    private var providerUserId: String = "google-user-1"

    companion object {
        fun aUserIdentityEntity(user: UserEntity) = UserIdentityEntityFixture(user)
    }

    fun withProviderUserId(value: String) = apply { providerUserId = value }

    fun build() =
        UserIdentityEntity(
            user = user,
            provider = UserProvider.GOOGLE,
            providerUserId = providerUserId,
        )
}
