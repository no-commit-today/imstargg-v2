package com.imstargg.api.brawlstars.application

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.brawlstars.domain.player.Player
import com.imstargg.api.brawlstars.domain.player.PlayerBrawler
import com.imstargg.api.brawlstars.domain.player.PlayerSearch
import com.imstargg.api.brawlstars.implement.PlayerRepository
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.api.support.OffsetLimit
import com.imstargg.api.support.Slice
import org.springframework.stereotype.Service

@Service
class PlayerService(
    private val playerRepository: PlayerRepository,
) {
    fun get(tag: BrawlStarsTag): Player =
        playerRepository.find(tag)
            ?: throw CoreException(ErrorType.NOT_FOUND, "tag=$tag")

    fun find(tag: BrawlStarsTag): Player? = playerRepository.find(tag)

    fun isDeleted(tag: BrawlStarsTag): Boolean = playerRepository.isDeleted(tag)

    fun getPlayerBrawlers(tag: BrawlStarsTag): List<PlayerBrawler> = playerRepository.findAllPlayerBrawler(tag)

    fun getPlayerBrawlerTrophies(tag: BrawlStarsTag): Map<BrawlStarsId, Int> = playerRepository.findAllPlayerBrawlerTrophies(tag)

    fun search(
        search: PlayerSearch,
        offsetLimit: OffsetLimit,
    ): Slice<Player> =
        if (BrawlStarsTag.isValid(search.query)) {
            playerRepository.searchByTag(BrawlStarsTag(search.query), offsetLimit)
        } else {
            playerRepository.searchByName(search.query, offsetLimit)
        }
}
