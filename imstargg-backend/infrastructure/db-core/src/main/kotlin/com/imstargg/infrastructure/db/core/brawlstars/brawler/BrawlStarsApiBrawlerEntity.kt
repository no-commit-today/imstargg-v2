package com.imstargg.infrastructure.db.core.brawlstars.brawler

import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.Table
import java.time.Instant

/**
 * 공식 API 가 준 마지막 브롤러 목록. 수집마다 통째로 바꾼다(덮어쓰기).
 * 등록된 브롤러(`brawler`)와 다르다. 감지가 둘을 비교한다.
 */
@Entity
@Table(
    name = "brawlstars_api_brawler",
    indexes = [
        Index(name = "uk_brawlstars_api_brawler__brawlstars_id", columnList = "brawlstars_id", unique = true),
    ],
)
class BrawlStarsApiBrawlerEntity(
    @Column(name = "brawlstars_id", updatable = false, nullable = false)
    val brawlStarsId: Long,
    @Column(name = "name", updatable = false, nullable = false)
    val name: String,
    @Column(name = "collected_at", updatable = false, nullable = false)
    val collectedAt: Instant,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "brawlstars_api_brawler_id")
    val id: Long? = null
}
