package com.imstargg.infrastructure.db.core.brawlstars.event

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
 * 공식 API 가 준 마지막 이벤트 모드 목록. 수집마다 통째로 바꾼다(덮어쓰기).
 * 등록된 모드(`battle_event_mode`)와 다르다. 이름은 응답에 없을 수 있다.
 */
@Entity
@Table(
    name = "brawlstars_api_event_mode",
    indexes = [
        Index(name = "uk_brawlstars_api_event_mode__brawlstars_id", columnList = "brawlstars_id", unique = true),
    ],
)
class BrawlStarsApiEventModeEntity(
    @Column(name = "brawlstars_id", updatable = false, nullable = false)
    val brawlStarsId: Long,
    @Column(name = "name", updatable = false)
    val name: String? = null,
    @Column(name = "collected_at", updatable = false, nullable = false)
    val collectedAt: Instant,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "brawlstars_api_event_mode_id")
    val id: Long? = null
}
