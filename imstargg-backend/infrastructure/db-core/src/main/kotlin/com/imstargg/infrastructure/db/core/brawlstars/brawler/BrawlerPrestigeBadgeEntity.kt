package com.imstargg.infrastructure.db.core.brawlstars.brawler

import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.Table

@Entity
@Table(
    name = "brawler_prestige_badge",
    indexes = [
        Index(name = "uk_brawler_prestige_badge__brawlstarsid_badgetier", columnList = "brawler_brawlstars_id, badge_tier", unique = true),
    ],
)
class BrawlerPrestigeBadgeEntity(
    @Column(name = "brawler_brawlstars_id", updatable = false, nullable = false)
    val brawlStarsId: Long,
    @Column(name = "badge_tier", updatable = false, nullable = false)
    val badgeTier: Int,
) : BaseTimeEntity() {
    @Column(name = "stored_name", updatable = false, nullable = false)
    val storedName: String = "brawler/prestige/$brawlStarsId/$badgeTier.png"

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "brawler_prestige_badge_id")
    val id: Long? = null
}
