package com.imstargg.api.brawlstars.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.support.CacheNames
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository

@Repository
class BrawlStarsImageRepositoryWithCache(
    private val brawlStarsImageRepository: BrawlStarsImageRepository,
) {
    @Cacheable(cacheNames = [CacheNames.BRAWLSTARS_IMAGE], key = "'playerIconImageUrls'")
    fun findPlayerIconImageUrls(): Map<BrawlStarsId, String> = brawlStarsImageRepository.findPlayerIconImageUrls()

    @Cacheable(cacheNames = [CacheNames.BRAWLSTARS_IMAGE], key = "'clubBadgeImageUrls'")
    fun findClubBadgeImageUrls(): Map<BrawlStarsId, String> = brawlStarsImageRepository.findClubBadgeImageUrls()
}
