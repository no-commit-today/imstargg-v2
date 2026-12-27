package com.imstargg.infrastructure.db.core.user

import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.ConstraintMode
import jakarta.persistence.Entity
import jakarta.persistence.FetchType
import jakarta.persistence.ForeignKey
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.JoinColumn
import jakarta.persistence.ManyToOne
import jakarta.persistence.Table
import java.time.Instant

@Entity
@Table(
    name = "user_session",
    indexes = [
        Index(name = "uk_user_session__token_hash", columnList = "token_hash", unique = true),
        Index(name = "ix_user_session__user_id", columnList = "user_id"),
    ],
)
class UserSessionEntity(
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", updatable = false, foreignKey = ForeignKey(ConstraintMode.NO_CONSTRAINT))
    val user: UserEntity,
    @Column(name = "token_hash", updatable = false, nullable = false, length = 64)
    val tokenHash: String,
    expiresAt: Instant,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "user_session_id")
    val id: Long? = null

    @Column(name = "expires_at", nullable = false)
    var expiresAt: Instant = expiresAt
        protected set

    fun extend(expiresAt: Instant) {
        this.expiresAt = expiresAt
    }
}
