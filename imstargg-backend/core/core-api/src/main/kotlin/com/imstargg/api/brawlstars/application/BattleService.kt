package com.imstargg.api.brawlstars.application

import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.brawlstars.domain.battle.Battle
import com.imstargg.api.brawlstars.implement.BattleRepository
import com.imstargg.api.brawlstars.implement.PlayerRepository
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.api.support.OffsetLimit
import com.imstargg.api.support.Slice
import org.springframework.stereotype.Service

@Service
class BattleService(
    private val playerRepository: PlayerRepository,
    private val battleRepository: BattleRepository,
) {
    fun getBattles(
        tag: BrawlStarsTag,
        offsetLimit: OffsetLimit,
    ): Slice<Battle> {
        val player =
            playerRepository.find(tag)
                ?: throw CoreException(ErrorType.NOT_FOUND, "tag=$tag")

        return battleRepository.find(player, offsetLimit)
    }
}
