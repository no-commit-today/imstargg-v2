package com.imstargg.infrastructure.db.core.brawlstars.battle.repository

import com.imstargg.infrastructure.db.core.brawlstars.battle.BattleTeamPlayerEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BattleTeamPlayerJpaRepository : JpaRepository<BattleTeamPlayerEntity, Long> {
    fun findAllByBattleIdIn(battleIds: List<Long>): List<BattleTeamPlayerEntity>
}
