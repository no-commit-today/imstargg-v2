package com.imstargg.api.brawlstars.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.brawler.BrawlerInfo
import com.imstargg.api.support.CacheNames
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository

@Repository
class BrawlerInfoRepositoryWithCache(
    private val brawlerInfoRepository: BrawlerInfoRepository,
) {
    /** 없음은 캐시에 두지 않는다. 문서를 올린 뒤의 조회가 바로 문서를 받게 한다. */
    @Cacheable(cacheNames = [CacheNames.BRAWLER_INFO], key = "#brawlerId", unless = "#result == null")
    fun find(brawlerId: BrawlStarsId): BrawlerInfo? = brawlerInfoRepository.find(brawlerId)
}
