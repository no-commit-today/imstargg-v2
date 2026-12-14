package com.imstargg.infrastructure.db.core.brawlstars.collection

import jakarta.persistence.Column
import jakarta.persistence.Embedded
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.IdClass
import jakarta.persistence.Table
import java.time.LocalDate

/**
 * 전체 수집 전투의 팀원 줄. 줄 하나가 브롤러 하나다(플레이어 안 브롤러 순번 `brawler_idx`).
 *
 * 테스트 DB(H2)의 테이블 생성과 `CleanUp.all()` 을 위한 매핑이다. 운영 코드는 이 엔티티로 읽거나 쓰지 않고
 * `CollectionBattleTeamPlayerJdbcRepository` 로 넣고 읽는다.
 *
 * 브롤러 이름과 트로피 변화가 NULL 을 받아야 해서 `BaseCollectionBattleTeamPlayerEntity` 를 잇지 않는다.
 * 수치와 밴은 순번 0 줄에만 있다.
 */
@Entity
@Table(name = "collection_full_battle_team_player")
@IdClass(CollectionFullBattleTeamPlayerEntityKey::class)
class CollectionFullBattleTeamPlayerEntity(
    @Id
    @Column(name = "battle_date", updatable = false, nullable = false)
    val battleDate: LocalDate,
    @Id
    @Column(name = "collection_full_battle_id", updatable = false, nullable = false)
    val collectionFullBattleId: Long,
    @Id
    @Column(name = "team_idx", updatable = false, nullable = false)
    val teamIdx: Int,
    @Id
    @Column(name = "player_idx", updatable = false, nullable = false)
    val playerIdx: Int,
    @Id
    @Column(name = "brawler_idx", updatable = false, nullable = false)
    val brawlerIdx: Int,
    @Column(name = "brawlstars_tag", length = 45, updatable = false, nullable = false)
    val brawlStarsTag: String,
    @Column(name = "name", length = 105, updatable = false, nullable = false)
    val name: String,
    @Column(name = "brawler_brawlstars_id", updatable = false, nullable = false)
    val brawlerBrawlStarsId: Long,
    @Column(name = "brawler_name", length = 65, updatable = false)
    val brawlerName: String?,
    @Column(name = "brawler_power", updatable = false, nullable = false)
    val brawlerPower: Int,
    @Column(name = "brawler_trophies", updatable = false, nullable = false)
    val brawlerTrophies: Int,
    @Column(name = "brawler_trophy_change", updatable = false)
    val brawlerTrophyChange: Int?,
    @Embedded
    val stats: CollectionBattleTeamPlayerStatsEmbeddable?,
    @Column(name = "banned_brawler_brawlstars_id", updatable = false)
    val bannedBrawlerBrawlStarsId: Long?,
    @Column(name = "banned_brawler_name", length = 65, updatable = false)
    val bannedBrawlerName: String?,
)
