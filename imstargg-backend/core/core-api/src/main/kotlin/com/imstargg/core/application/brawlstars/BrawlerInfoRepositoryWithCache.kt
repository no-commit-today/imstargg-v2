package com.imstargg.core.application.brawlstars

import com.imstargg.core.config.CacheNames
import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.core.domain.brawlstars.brawler.BrawlerInfo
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
