package com.imstargg.api.brawlstars.application

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.brawler.Brawler
import com.imstargg.api.brawlstars.domain.brawler.BrawlerItems
import com.imstargg.api.brawlstars.domain.brawler.BrawlerWithItems
import com.imstargg.api.brawlstars.domain.brawler.Brawlers
import com.imstargg.api.brawlstars.implement.BrawlerRepositoryWithCache
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import org.springframework.stereotype.Service

@Service
class BrawlerService(
    private val brawlerRepositoryWithCache: BrawlerRepositoryWithCache,
) {
    fun get(id: BrawlStarsId): Brawler =
        brawlerRepositoryWithCache.findBrawlers().find(id)
            ?: throw CoreException(ErrorType.NOT_FOUND, "id=$id")

    /** id 오름차순이다. */
    fun getBrawlers(): Brawlers = brawlerRepositoryWithCache.findBrawlers()

    fun getAll(): List<Brawler> = getBrawlers().all()

    fun getBrawlerWithItems(id: BrawlStarsId): BrawlerWithItems {
        val brawler = get(id)
        val items =
            brawlerRepositoryWithCache.findAllBrawlerItems()[id]
                ?: BrawlerItems(
                    gadgets = emptyList(),
                    gears = emptyList(),
                    starPowers = emptyList(),
                    hyperCharge = null,
                    buffies = null,
                )
        return BrawlerWithItems(brawler, items)
    }

    fun search(name: String): List<Brawler> {
        val brawlers = getAll()
        if (name.isBlank()) return brawlers
        return brawlers.filter { it.name.containsIgnoreCase(name) }
    }
}
