package com.imstargg.infrastructure.db.core.brawlstars.collection

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.IdClass
import jakarta.persistence.Table
import java.time.LocalDate

@Entity
@Table(name = "stats_result_battle_team_player")
@IdClass(CollectionBattleTeamPlayerEntityKey::class)
class CollectionResultBattleTeamPlayerEntity(
    battleDate: LocalDate,
    @Id
    @Column(name = "stats_result_battle_id", updatable = false, nullable = false)
    val collectionBattleId: Long,
    teamIdx: Int,
    playerIdx: Int,
    brawlStarsTag: String,
    name: String,
    brawlerBrawlStarsId: Long,
    brawlerPower: Int,
    brawlerTrophies: Int,
) : BaseCollectionBattleTeamPlayerEntity(
        battleDate = battleDate,
        teamIdx = teamIdx,
        playerIdx = playerIdx,
        brawlStarsTag = brawlStarsTag,
        name = name,
        brawlerBrawlStarsId = brawlerBrawlStarsId,
        brawlerPower = brawlerPower,
        brawlerTrophies = brawlerTrophies,
    )
