package com.imstargg.infrastructure.db.core.user.repository

import com.imstargg.infrastructure.db.core.user.UserSessionEntity

interface UserSessionJpaRepositoryCustom {
    /**
     * 세션을 사용자와 함께 읽는다. 사용자 행이 없는 세션은 찾지 않는다.
     *
     * 지연 로딩 프록시에서 사용자 ID 만 꺼내면 `users` 를 읽지 않아, 탈퇴한 사용자의 세션이 통과한다.
     */
    fun findWithUserByTokenHash(tokenHash: String): UserSessionEntity?
}
