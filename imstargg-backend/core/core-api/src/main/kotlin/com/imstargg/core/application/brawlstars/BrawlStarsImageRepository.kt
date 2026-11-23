package com.imstargg.core.application.brawlstars

import com.imstargg.core.config.CloudFrontProperties
import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerPrestigeBadgeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
@Transactional(readOnly = true)
class BrawlStarsImageRepository(
    private val brawlStarsImageJpaRepository: BrawlStarsImageJpaRepository,
    private val brawlerPrestigeBadgeJpaRepository: BrawlerPrestigeBadgeJpaRepository,
    private val cloudFrontProperties: CloudFrontProperties,
) {
    fun findPlayerIconImageUrls(): Map<BrawlStarsId, String> = findImageUrls(BrawlStarsImageType.PLAYER_ICON)

    fun findClubBadgeImageUrls(): Map<BrawlStarsId, String> = findImageUrls(BrawlStarsImageType.CLUB_BADGE)

    fun findBrawlerPrestigeBadgeImageUrls(): Map<Pair<BrawlStarsId, Int>, String> =
        brawlerPrestigeBadgeJpaRepository.findAll().associate { badge ->
            (BrawlStarsId(badge.brawlStarsId) to badge.badgeTier) to "${cloudFrontProperties.baseUrl}/${badge.storedName}"
        }

    private fun findImageUrls(type: BrawlStarsImageType): Map<BrawlStarsId, String> =
        brawlStarsImageJpaRepository
            .findAllByTypeIn(listOf(type))
            .associate { BrawlStarsId(it.brawlStarsId) to "${cloudFrontProperties.baseUrl}/${it.storedName}" }
}
