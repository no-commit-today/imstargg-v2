package com.imstargg.api.brawlstars.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.brawler.BrawlerInfo
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerInfoJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
@Transactional(readOnly = true)
class BrawlerInfoRepository(
    private val brawlerInfoJpaRepository: BrawlerInfoJpaRepository,
) {
    fun find(brawlerId: BrawlStarsId): BrawlerInfo? =
        brawlerInfoJpaRepository
            .findByBrawlerBrawlStarsId(brawlerId.value)
            ?.let { BrawlerInfo(brawlerId = BrawlStarsId(it.brawlerBrawlStarsId), document = it.document) }
}
