package com.imstargg.api.brawlstars.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.implement.CloudFrontProperties
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
@Transactional(readOnly = true)
class BrawlStarsImageRepository(
    private val brawlStarsImageJpaRepository: BrawlStarsImageJpaRepository,
    private val cloudFrontProperties: CloudFrontProperties,
) {
    fun findPlayerIconImageUrls(): Map<BrawlStarsId, String> = findImageUrls(BrawlStarsImageType.PLAYER_ICON)

    fun findClubBadgeImageUrls(): Map<BrawlStarsId, String> = findImageUrls(BrawlStarsImageType.CLUB_BADGE)

    private fun findImageUrls(type: BrawlStarsImageType): Map<BrawlStarsId, String> =
        brawlStarsImageJpaRepository
            .findAllByTypeIn(listOf(type))
            .associate { BrawlStarsId(it.brawlStarsId) to "${cloudFrontProperties.baseUrl}/${it.storedName}" }
}
