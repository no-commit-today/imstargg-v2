package com.imstargg.infrastructure.db.core.brawlstars.player

import com.imstargg.core.enums.PlayerStatus
import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.AttributeOverride
import jakarta.persistence.AttributeOverrides
import jakarta.persistence.Column
import jakarta.persistence.Embedded
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.Table

@Entity
@Table(
    name = "player",
    indexes = [
        Index(name = "uk_player__brawlstarstag", columnList = "brawlstars_tag", unique = true),
        // 아래 두 인덱스는 schema.sql 에서 varchar_pattern_ops(LIKE 패턴 검색용) 연산자 클래스를 사용 —
        // JPA @Index 로는 연산자 클래스를 표현할 수 없어 columnList 는 컬럼명만 반영 (실제 DDL 은 schema.sql 참조)
        Index(name = "ix_player__name", columnList = "name"),
        Index(name = "ix_player__brawlstars_tag", columnList = "brawlstars_tag"),
    ],
)
class PlayerEntity(
    @Column(name = "brawlstars_tag", length = 45, updatable = false, nullable = false)
    val brawlStarsTag: String,
    name: String,
    nameColor: String?,
    iconBrawlStarsId: Long,
    trophies: Int,
    highestTrophies: Int,
    expLevel: Int,
    expPoints: Int,
    qualifiedFromChampionshipChallenge: Boolean,
    victories3vs3: Int,
    victoriesSolo: Int,
    victoriesDuo: Int,
    bestRoboRumbleTime: Int,
    bestTimeAsBigBrawler: Int,
    totalPrestigeLevel: Int,
    club: PlayerClubEmbeddable?,
    fame: Int = 0,
    fameTierName: String = "",
    rankedSeasonId: Int = 0,
    rankedRank: PlayerRankedRankEmbeddable = PlayerRankedRankEmbeddable(),
    rankedElo: Int = 0,
    highestSeasonRankedRank: PlayerRankedRankEmbeddable = PlayerRankedRankEmbeddable(),
    highestSeasonRankedElo: Int = 0,
    highestAllTimeRankedRank: PlayerRankedRankEmbeddable = PlayerRankedRankEmbeddable(),
    highestAllTimeRankedElo: Int = 0,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "player_id")
    val id: Long? = null

    @Column(name = "name", length = 105, nullable = false)
    var name: String = name
        protected set

    @Column(name = "name_color", length = 45)
    var nameColor: String? = nameColor
        protected set

    @Column(name = "icon_brawlstars_id", nullable = false)
    var iconBrawlStarsId: Long = iconBrawlStarsId
        protected set

    @Column(name = "trophies", nullable = false)
    var trophies: Int = trophies
        protected set

    @Column(name = "highest_trophies", nullable = false)
    var highestTrophies: Int = highestTrophies
        protected set

    @Column(name = "exp_level", nullable = false)
    var expLevel: Int = expLevel
        protected set

    @Column(name = "exp_points", nullable = false)
    var expPoints: Int = expPoints
        protected set

    @Column(name = "qualified_from_championship_challenge", nullable = false)
    var qualifiedFromChampionshipChallenge: Boolean = qualifiedFromChampionshipChallenge
        protected set

    @Column(name = "victories_3vs3", nullable = false)
    var victories3vs3: Int = victories3vs3
        protected set

    @Column(name = "victories_solo", nullable = false)
    var victoriesSolo: Int = victoriesSolo
        protected set

    @Column(name = "victories_duo", nullable = false)
    var victoriesDuo: Int = victoriesDuo
        protected set

    @Column(name = "best_robo_rumble_time", nullable = false)
    var bestRoboRumbleTime: Int = bestRoboRumbleTime
        protected set

    @Column(name = "best_time_as_big_brawler", nullable = false)
    var bestTimeAsBigBrawler: Int = bestTimeAsBigBrawler
        protected set

    @Column(name = "total_prestige_level", nullable = false)
    var totalPrestigeLevel: Int = totalPrestigeLevel
        protected set

    @Column(name = "fame", nullable = false)
    var fame: Int = fame
        protected set

    @Column(name = "fame_tier_name", length = 45, nullable = false)
    var fameTierName: String = fameTierName
        protected set

    @Column(name = "ranked_season_id", nullable = false)
    var rankedSeasonId: Int = rankedSeasonId
        protected set

    @Embedded
    @AttributeOverrides(
        AttributeOverride(name = "value", column = Column(name = "ranked_rank", nullable = false)),
        AttributeOverride(name = "name", column = Column(name = "ranked_rank_name", nullable = false, length = 45)),
    )
    var rankedRank: PlayerRankedRankEmbeddable = rankedRank
        protected set

    @Column(name = "ranked_elo", nullable = false)
    var rankedElo: Int = rankedElo
        protected set

    @Embedded
    @AttributeOverrides(
        AttributeOverride(name = "value", column = Column(name = "highest_season_ranked_rank", nullable = false)),
        AttributeOverride(name = "name", column = Column(name = "highest_season_ranked_rank_name", nullable = false, length = 45)),
    )
    var highestSeasonRankedRank: PlayerRankedRankEmbeddable = highestSeasonRankedRank
        protected set

    @Column(name = "highest_season_ranked_elo", nullable = false)
    var highestSeasonRankedElo: Int = highestSeasonRankedElo
        protected set

    @Embedded
    @AttributeOverrides(
        AttributeOverride(name = "value", column = Column(name = "highest_all_time_ranked_rank", nullable = false)),
        AttributeOverride(name = "name", column = Column(name = "highest_all_time_ranked_rank_name", nullable = false, length = 45)),
    )
    var highestAllTimeRankedRank: PlayerRankedRankEmbeddable = highestAllTimeRankedRank
        protected set

    @Column(name = "highest_all_time_ranked_elo", nullable = false)
    var highestAllTimeRankedElo: Int = highestAllTimeRankedElo
        protected set

    @Embedded
    var club: PlayerClubEmbeddable? = club
        protected set

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 25, nullable = false)
    var status: PlayerStatus = PlayerStatus.ACTIVE
        protected set

    fun markDeleted() {
        status = PlayerStatus.DELETED
    }

    /** 받은 프로필을 반영한다. 프로필을 받았다는 것은 게임에 있다는 뜻이므로 삭제 상태도 함께 푼다. */
    fun update(
        name: String,
        nameColor: String?,
        iconBrawlStarsId: Long,
        trophies: Int,
        highestTrophies: Int,
        expLevel: Int,
        expPoints: Int,
        qualifiedFromChampionshipChallenge: Boolean,
        victories3vs3: Int,
        victoriesSolo: Int,
        victoriesDuo: Int,
        bestRoboRumbleTime: Int,
        bestTimeAsBigBrawler: Int,
        totalPrestigeLevel: Int,
        club: PlayerClubEmbeddable?,
        fame: Int,
        fameTierName: String,
        rankedSeasonId: Int,
        rankedRank: PlayerRankedRankEmbeddable,
        rankedElo: Int,
        highestSeasonRankedRank: PlayerRankedRankEmbeddable,
        highestSeasonRankedElo: Int,
        highestAllTimeRankedRank: PlayerRankedRankEmbeddable,
        highestAllTimeRankedElo: Int,
    ) {
        this.name = name
        this.nameColor = nameColor
        this.iconBrawlStarsId = iconBrawlStarsId
        this.trophies = trophies
        this.highestTrophies = highestTrophies
        this.expLevel = expLevel
        this.expPoints = expPoints
        this.qualifiedFromChampionshipChallenge = qualifiedFromChampionshipChallenge
        this.victories3vs3 = victories3vs3
        this.victoriesSolo = victoriesSolo
        this.victoriesDuo = victoriesDuo
        this.bestRoboRumbleTime = bestRoboRumbleTime
        this.bestTimeAsBigBrawler = bestTimeAsBigBrawler
        this.totalPrestigeLevel = totalPrestigeLevel
        this.club = club
        this.fame = fame
        this.fameTierName = fameTierName
        this.rankedSeasonId = rankedSeasonId
        this.rankedRank = rankedRank
        this.rankedElo = rankedElo
        this.highestSeasonRankedRank = highestSeasonRankedRank
        this.highestSeasonRankedElo = highestSeasonRankedElo
        this.highestAllTimeRankedRank = highestAllTimeRankedRank
        this.highestAllTimeRankedElo = highestAllTimeRankedElo
        this.status = PlayerStatus.ACTIVE
    }
}
