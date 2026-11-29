package com.imstargg.core.application.brawlstars

import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.core.domain.brawlstars.brawler.BrawlerInfo
import com.imstargg.core.error.CoreException
import com.imstargg.core.error.ErrorType
import org.springframework.stereotype.Service

@Service
class BrawlerInfoService(
    private val brawlerInfoRepositoryWithCache: BrawlerInfoRepositoryWithCache,
) {
    fun get(brawlerId: BrawlStarsId): BrawlerInfo =
        brawlerInfoRepositoryWithCache.find(brawlerId)
            ?: throw CoreException(ErrorType.NOT_FOUND, "brawlerId=$brawlerId")
}
