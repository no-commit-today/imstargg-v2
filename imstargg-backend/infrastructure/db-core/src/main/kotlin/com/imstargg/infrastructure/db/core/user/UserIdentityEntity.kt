package com.imstargg.infrastructure.db.core.user

import com.imstargg.core.enums.user.UserProvider
import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.ConstraintMode
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.FetchType
import jakarta.persistence.ForeignKey
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.JoinColumn
import jakarta.persistence.ManyToOne
import jakarta.persistence.Table

/** 사용자의 로그인 수단. 한 사용자에 여럿일 수 있고, 제공자의 식별자 하나는 한 사용자에만 이어진다 */
@Entity
@Table(
    name = "user_identity",
    indexes = [
        Index(
            name = "uk_user_identity__provider__provider_user_id",
            columnList = "provider, provider_user_id",
            unique = true,
        ),
        Index(name = "ix_user_identity__user_id", columnList = "user_id"),
    ],
)
class UserIdentityEntity(
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", updatable = false, foreignKey = ForeignKey(ConstraintMode.NO_CONSTRAINT))
    val user: UserEntity,
    @Enumerated(EnumType.STRING)
    @Column(name = "provider", updatable = false, nullable = false, length = 32)
    val provider: UserProvider,
    @Column(name = "provider_user_id", updatable = false, nullable = false, length = 255)
    val providerUserId: String,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "user_identity_id")
    val id: Long? = null
}
