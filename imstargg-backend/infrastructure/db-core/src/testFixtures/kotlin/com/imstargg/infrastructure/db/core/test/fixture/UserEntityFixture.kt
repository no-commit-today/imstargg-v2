package com.imstargg.infrastructure.db.core.test.fixture

import com.imstargg.infrastructure.db.core.user.UserEntity

class UserEntityFixture {
    companion object {
        fun aUserEntity() = UserEntityFixture()
    }

    fun build() = UserEntity()
}
