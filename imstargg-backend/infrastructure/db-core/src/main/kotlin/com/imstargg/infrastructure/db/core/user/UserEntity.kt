package com.imstargg.infrastructure.db.core.user

import com.imstargg.core.enums.user.UserProvider
import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.Table

/** `user` 는 PostgreSQL 과 H2 의 예약어라 테이블 이름만 `users` 다. */
@Entity
@Table(
    name = "users",
    indexes = [
        Index(name = "uk_users__provider__provider_user_id", columnList = "provider, provider_user_id", unique = true),
    ],
)
class UserEntity(
    @Enumerated(EnumType.STRING)
    @Column(name = "provider", updatable = false, nullable = false, length = 32)
    val provider: UserProvider,
    @Column(name = "provider_user_id", updatable = false, nullable = false, length = 255)
    val providerUserId: String,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "user_id")
    val id: Long? = null
}
