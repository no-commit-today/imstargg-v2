package com.imstargg.api.brawlstars.application

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.brawler.BrawlerInfo
import com.imstargg.api.brawlstars.implement.BrawlerInfoRepositoryWithCache
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import org.springframework.stereotype.Service

@Service
class BrawlerInfoService(
    private val brawlerInfoRepositoryWithCache: BrawlerInfoRepositoryWithCache,
) {
    fun get(brawlerId: BrawlStarsId): BrawlerInfo =
        brawlerInfoRepositoryWithCache.find(brawlerId)
            ?: throw CoreException(ErrorType.NOT_FOUND, "brawlerId=$brawlerId")
}
