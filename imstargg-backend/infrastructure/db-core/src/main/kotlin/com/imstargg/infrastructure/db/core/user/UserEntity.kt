package com.imstargg.infrastructure.db.core.user

import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table

/**
 * 어떻게 로그인하는지는 [UserIdentityEntity] 가 안다. 다른 테이블은 사용자 ID 만 가리킨다.
 *
 * `user` 는 PostgreSQL 과 H2 의 예약어라 테이블 이름만 `users` 다.
 */
@Entity
@Table(name = "users")
class UserEntity : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "user_id")
    val id: Long? = null
}
