package com.imstargg.api.user.domain

import com.imstargg.core.enums.user.UserProvider

/** 로그인 제공자가 사용자에게 붙인 식별자. 구글이면 ID 토큰의 `sub` 다 */
data class ProviderUserId(
    val provider: UserProvider,
    val value: String,
) {
    init {
        require(value.isNotBlank()) { "ProviderUserId value must not be blank" }
    }
}
