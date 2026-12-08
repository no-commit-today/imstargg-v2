package com.imstargg.infrastructure.db.core.brawlstars.brawler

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
import java.time.Instant

/**
 * 공식 API 가 준 마지막 브롤러 하위 항목 목록(스타파워·가젯·하이퍼차지·기어). 수집마다 통째로 바꾼다.
 * 기어 id 는 여러 브롤러가 함께 쓰므로 유일 키에 브롤러가 든다.
 */
@Entity
@Table(
    name = "brawlstars_api_brawler_item",
    indexes = [
        Index(
            name = "uk_brawlstars_api_brawler_item__brawler_type_id",
            columnList = "brawler_brawlstars_id, type, brawlstars_id",
            unique = true,
        ),
    ],
)
class BrawlStarsApiBrawlerItemEntity(
    @Column(name = "brawler_brawlstars_id", updatable = false, nullable = false)
    val brawlerBrawlStarsId: Long,
    @Enumerated(EnumType.STRING)
    @Column(name = "type", updatable = false, nullable = false, length = 30)
    val type: BrawlStarsApiBrawlerItemType,
    @Column(name = "brawlstars_id", updatable = false, nullable = false)
    val brawlStarsId: Long,
    @Column(name = "name", updatable = false, nullable = false)
    val name: String,
    @Column(name = "collected_at", updatable = false, nullable = false)
    val collectedAt: Instant,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "brawlstars_api_brawler_item_id")
    val id: Long? = null
}
