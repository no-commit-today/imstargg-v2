package com.imstargg.infrastructure.db.core.statistics.battle

import jakarta.persistence.Column
import jakarta.persistence.Id
import jakarta.persistence.MappedSuperclass
import java.time.LocalDate

@MappedSuperclass
abstract class BaseStatsBattleTeamPlayerEntity(
    @Id
    @Column(name = "battle_date", updatable = false, nullable = false)
    val battleDate: LocalDate,
    @Id
    @Column(name = "team_idx", updatable = false, nullable = false)
    val teamIdx: Int,
    @Id
    @Column(name = "player_idx", updatable = false, nullable = false)
    val playerIdx: Int,
    @Column(name = "brawlstars_tag", length = 45, updatable = false, nullable = false)
    val brawlStarsTag: String,
    @Column(name = "name", length = 105, updatable = false, nullable = false)
    val name: String,
    @Column(name = "brawler_brawlstars_id", updatable = false, nullable = false)
    val brawlerBrawlStarsId: Long,
    @Column(name = "brawler_name", length = 65, updatable = false, nullable = false)
    val brawlerName: String = "",
    @Column(name = "brawler_power", updatable = false, nullable = false)
    val brawlerPower: Int,
    @Column(name = "brawler_trophies", updatable = false, nullable = false)
    val brawlerTrophies: Int,
    @Column(name = "brawler_trophy_change", updatable = false, nullable = false)
    val brawlerTrophyChange: Int = 0,
    @Column(name = "stats_kills", updatable = false, nullable = false)
    val statsKills: Int = 0,
    @Column(name = "stats_deaths", updatable = false, nullable = false)
    val statsDeaths: Int = 0,
    @Column(name = "stats_damage_dealt", updatable = false, nullable = false)
    val statsDamageDealt: Int = 0,
    @Column(name = "stats_healing", updatable = false, nullable = false)
    val statsHealing: Int = 0,
    @Column(name = "stats_damage_taken", updatable = false, nullable = false)
    val statsDamageTaken: Int = 0,
    @Column(name = "stats_mode_stat_type", length = 45, updatable = false, nullable = false)
    val statsModeStatType: String = "",
    @Column(name = "stats_mode_stat_value", updatable = false, nullable = false)
    val statsModeStatValue: Int = 0,
    @Column(name = "banned_brawler_brawlstars_id", updatable = false, nullable = false)
    val bannedBrawlerBrawlStarsId: Long = 0,
    @Column(name = "banned_brawler_name", length = 65, updatable = false, nullable = false)
    val bannedBrawlerName: String = "",
)
