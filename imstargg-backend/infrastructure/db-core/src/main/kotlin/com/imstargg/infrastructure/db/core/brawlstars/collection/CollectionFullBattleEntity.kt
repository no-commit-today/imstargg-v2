package com.imstargg.infrastructure.db.core.brawlstars.collection

import com.imstargg.infrastructure.db.core.BaseTimeEntity
import com.imstargg.support.datetime.toKoreaLocalDate
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.SequenceGenerator
import jakarta.persistence.Table
import java.time.Instant
import java.time.LocalDate

/**
 * 전체 수집 전투의 헤더. 줄 하나가 전투 하나다. 응답에 없는 값은 NULL 로 둔다(0 이나 빈 문자열로 바꾸지 않는다).
 *
 * ID 는 시퀀스 하나에서 받아 날짜가 달라도 겹치지 않는다. 읽을 때는 수집 헤더처럼 날짜와 ID 를 함께 건다.
 */
@Entity
@Table(
    name = "collection_full_battle",
    indexes = [
        Index(
            name = "uk_collection_full_battle__battle_date_battle_key",
            columnList = "battle_date, battle_key",
            unique = true,
        ),
    ],
)
class CollectionFullBattleEntity(
    @Column(name = "battle_key", updatable = false, nullable = false)
    val battleKey: String,
    @Column(name = "battle_at", updatable = false, nullable = false)
    val battleAt: Instant,
    @Column(name = "event_brawlstars_id", updatable = false, nullable = false)
    val eventBrawlStarsId: Long,
    @Column(name = "event_mode_brawlstars_id", updatable = false, nullable = false)
    val eventModeBrawlStarsId: Long,
    @Column(name = "event_mode", length = 65, updatable = false, nullable = false)
    val eventMode: String,
    @Column(name = "event_map", length = 65, updatable = false)
    val eventMap: String?,
    @Column(name = "mode", length = 65, updatable = false)
    val mode: String?,
    @Column(name = "type", length = 65, updatable = false)
    val type: String?,
    @Column(name = "result", length = 25, updatable = false)
    val result: String?,
    @Column(name = "battle_rank", updatable = false)
    val battleRank: Int?,
    @Column(name = "duration", updatable = false)
    val duration: Int?,
    @Column(name = "trophy_change", updatable = false)
    val trophyChange: Int?,
    @Column(name = "star_player_brawlstars_tag", length = 45, updatable = false)
    val starPlayerBrawlStarsTag: String?,
    @Column(name = "level_brawlstars_id", updatable = false)
    val levelBrawlStarsId: Int?,
    @Column(name = "level_name", length = 65, updatable = false)
    val levelName: String?,
    @Column(name = "has_brawler_list", updatable = false, nullable = false)
    val hasBrawlerList: Boolean,
    @Column(name = "player_brawlstars_tag", length = 45, updatable = false, nullable = false)
    val playerBrawlStarsTag: String,
) : BaseTimeEntity() {
    @Column(name = "battle_date", updatable = false, nullable = false)
    val battleDate: LocalDate = battleAt.toKoreaLocalDate()

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "collectionFullBattleSeq")
    @SequenceGenerator(
        name = "collectionFullBattleSeq",
        sequenceName = "collection_full_battle_seq",
        allocationSize = 100,
    )
    @Column(name = "collection_full_battle_id", nullable = false)
    val id: Long? = null
}
