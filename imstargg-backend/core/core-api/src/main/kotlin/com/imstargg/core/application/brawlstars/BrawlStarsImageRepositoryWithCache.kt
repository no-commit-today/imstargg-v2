package com.imstargg.core.application.brawlstars

import com.imstargg.core.config.CacheNames
import com.imstargg.core.domain.brawlstars.BrawlStarsId
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository

@Repository
class BrawlStarsImageRepositoryWithCache(
    private val brawlStarsImageRepository: BrawlStarsImageRepository,
) {
    @Cacheable(cacheNames = [CacheNames.BRAWLSTARS_IMAGE], key = "'brawlerPrestigeBadgeImageUrls'")
    fun findBrawlerPrestigeBadgeImageUrls(): Map<Pair<BrawlStarsId, Int>, String> =
        brawlStarsImageRepository.findBrawlerPrestigeBadgeImageUrls()

    @Cacheable(cacheNames = [CacheNames.BRAWLSTARS_IMAGE], key = "'playerIconImageUrls'")
    fun findPlayerIconImageUrls(): Map<BrawlStarsId, String> = brawlStarsImageRepository.findPlayerIconImageUrls()

    @Cacheable(cacheNames = [CacheNames.BRAWLSTARS_IMAGE], key = "'clubBadgeImageUrls'")
    fun findClubBadgeImageUrls(): Map<BrawlStarsId, String> = brawlStarsImageRepository.findClubBadgeImageUrls()
}
