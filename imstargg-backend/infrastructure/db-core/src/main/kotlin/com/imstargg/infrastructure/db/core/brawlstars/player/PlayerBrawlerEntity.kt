package com.imstargg.infrastructure.db.core.brawlstars.player

import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.ConstraintMode
import jakarta.persistence.Embedded
import jakarta.persistence.Entity
import jakarta.persistence.FetchType
import jakarta.persistence.ForeignKey
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.JoinColumn
import jakarta.persistence.ManyToOne
import jakarta.persistence.SequenceGenerator
import jakarta.persistence.Table

/** 생성자 인자에 기본값을 두지 않는다. 이유는 [PlayerEntity] 와 같다. */
@Entity
@Table(
    name = "player_brawler",
    indexes = [
        Index(name = "uk_playerbrawler__playerid_brawlerbrawlstarsid", columnList = "player_id, brawler_brawlstars_id", unique = true),
    ],
)
class PlayerBrawlerEntity(
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "player_id", updatable = false, foreignKey = ForeignKey(ConstraintMode.NO_CONSTRAINT))
    val player: PlayerEntity,
    @Column(name = "brawler_brawlstars_id", updatable = false, nullable = false)
    val brawlerBrawlStarsId: Long,
    power: Int,
    rank: Int,
    trophies: Int,
    highestTrophies: Int,
    prestigeLevel: Int,
    currentWinStreak: Int,
    maxWinStreak: Int,
    skin: PlayerBrawlerSkinEmbeddable,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "playerBrawlerSeq")
    @SequenceGenerator(
        name = "playerBrawlerSeq",
        sequenceName = "player_brawler_seq",
        allocationSize = 100,
    )
    @Column(name = "player_brawler_id")
    val id: Long? = null

    @Column(name = "power", nullable = false)
    var power: Int = power
        protected set

    @Column(name = "trophy_rank", nullable = false)
    var rank: Int = rank
        protected set

    @Column(name = "trophies", nullable = false)
    var trophies: Int = trophies
        protected set

    @Column(name = "highest_trophies", nullable = false)
    var highestTrophies: Int = highestTrophies
        protected set

    @Column(name = "prestige_level", nullable = false)
    var prestigeLevel: Int = prestigeLevel
        protected set

    @Column(name = "current_win_streak", nullable = false)
    var currentWinStreak: Int = currentWinStreak
        protected set

    @Column(name = "max_win_streak", nullable = false)
    var maxWinStreak: Int = maxWinStreak
        protected set

    @Embedded
    var skin: PlayerBrawlerSkinEmbeddable = skin
        protected set

    fun update(
        power: Int,
        rank: Int,
        trophies: Int,
        highestTrophies: Int,
        prestigeLevel: Int,
        currentWinStreak: Int,
        maxWinStreak: Int,
        skin: PlayerBrawlerSkinEmbeddable,
    ) {
        this.power = power
        this.rank = rank
        this.trophies = trophies
        this.highestTrophies = highestTrophies
        this.prestigeLevel = prestigeLevel
        this.currentWinStreak = currentWinStreak
        this.maxWinStreak = maxWinStreak
        this.skin = skin
    }
}
