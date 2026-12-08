package com.imstargg.api.brawlstars.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.brawler.Brawler
import com.imstargg.api.brawlstars.domain.brawler.BrawlerItems
import com.imstargg.api.brawlstars.domain.brawler.Brawlers
import com.imstargg.api.support.CacheNames
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository

@Repository
class BrawlerRepositoryWithCache(
    private val brawlerRepository: BrawlerRepository,
) {
    @Cacheable(cacheNames = [CacheNames.BRAWLER], key = "'brawlers'")
    fun findBrawlers(): Brawlers = Brawlers(findAllBrawlers())

    @Cacheable(cacheNames = [CacheNames.BRAWLER], key = "'brawlerList'")
    fun findAllBrawlers(): List<Brawler> =
        brawlerRepository
            .findAll()
            .sortedBy { it.id.value }

    @Cacheable(cacheNames = [CacheNames.BRAWLER], key = "'brawlerItems'")
    fun findAllBrawlerItems(): Map<BrawlStarsId, BrawlerItems> = brawlerRepository.findAllBrawlerItems()
}
