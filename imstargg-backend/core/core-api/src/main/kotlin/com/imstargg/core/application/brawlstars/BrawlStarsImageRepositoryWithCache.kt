package com.imstargg.core.application.brawlstars

import com.imstargg.core.config.CacheNames
import com.imstargg.core.domain.brawlstars.BrawlStarsId
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository

/**
 * 아이콘·배지 주소 표의 로컬 캐시. 새로 올린 이미지는 캐시가 만료된 뒤(최대 5분)에 응답에 실린다.
 */
@Repository
class BrawlStarsImageRepositoryWithCache(
    private val brawlStarsImageRepository: BrawlStarsImageRepository,
) {
    @Cacheable(cacheNames = [CacheNames.BRAWLSTARS_IMAGE], key = "'playerIconImageUrls'")
    fun findPlayerIconImageUrls(): Map<BrawlStarsId, String> = brawlStarsImageRepository.findPlayerIconImageUrls()

    @Cacheable(cacheNames = [CacheNames.BRAWLSTARS_IMAGE], key = "'clubBadgeImageUrls'")
    fun findClubBadgeImageUrls(): Map<BrawlStarsId, String> = brawlStarsImageRepository.findClubBadgeImageUrls()
}
