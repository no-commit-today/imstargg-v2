package com.imstargg.infrastructure.db.core.brawlstars.player

import com.imstargg.core.enums.ClubStatus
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

/** 생성자 인자에 기본값을 두지 않는다. 이유는 [PlayerEntity] 와 같다. */
@Entity
@Table(
    name = "club",
    indexes = [
        Index(name = "uk_club__brawlstarstag", columnList = "brawlstars_tag", unique = true),
        // 아래 두 인덱스는 schema.sql 에서 varchar_pattern_ops(LIKE 패턴 검색용) 연산자 클래스를 사용 —
        // JPA @Index 로는 연산자 클래스를 표현할 수 없어 columnList 는 컬럼명만 반영 (실제 DDL 은 schema.sql 참조)
        Index(name = "ix_club__name", columnList = "name"),
        Index(name = "ix_club__brawlstars_tag", columnList = "brawlstars_tag"),
    ],
)
class ClubEntity(
    @Column(name = "brawlstars_tag", length = 45, updatable = false, nullable = false)
    val brawlStarsTag: String,
    badgeBrawlStarsId: Long,
    name: String,
    description: String,
    type: String,
    requiredTrophies: Int,
    trophies: Int,
    familyFriendly: Boolean,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "club_id")
    val id: Long? = null

    @Column(name = "badge_brawlstars_id", nullable = false)
    var badgeBrawlStarsId: Long = badgeBrawlStarsId
        protected set

    @Column(name = "name", length = 105, nullable = false)
    var name: String = name
        protected set

    @Column(name = "description", length = 500, nullable = false)
    var description: String = description
        protected set

    @Column(name = "type", length = 45, nullable = false)
    var type: String = type
        protected set

    @Column(name = "required_trophies", nullable = false)
    var requiredTrophies: Int = requiredTrophies
        protected set

    @Column(name = "trophies", nullable = false)
    var trophies: Int = trophies
        protected set

    @Column(name = "family_friendly", nullable = false)
    var familyFriendly: Boolean = familyFriendly
        protected set

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 25, nullable = false)
    var status: ClubStatus = ClubStatus.ACTIVE
        protected set

    fun markDeleted() {
        status = ClubStatus.DELETED
    }

    /** 받은 클럽 정보를 반영한다. 정보를 받았다는 것은 게임에 있다는 뜻이므로 삭제 상태도 함께 푼다. */
    fun update(
        badgeBrawlStarsId: Long,
        name: String,
        description: String,
        type: String,
        requiredTrophies: Int,
        trophies: Int,
        familyFriendly: Boolean,
    ) {
        this.badgeBrawlStarsId = badgeBrawlStarsId
        this.name = name
        this.description = description
        this.type = type
        this.requiredTrophies = requiredTrophies
        this.trophies = trophies
        this.familyFriendly = familyFriendly
        this.status = ClubStatus.ACTIVE
    }
}
