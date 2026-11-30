package com.imstargg.core.application.brawlstars

import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.core.domain.brawlstars.brawler.BrawlerInfo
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
