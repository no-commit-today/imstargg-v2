package com.imstargg.core.application.brawlstars

import com.imstargg.core.config.CloudFrontProperties
import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

/**
 * 부모 엔티티 없이 id 로만 저장되는 이미지(플레이어 아이콘, 클럽 배지)의 주소를 유형별 표로 읽는다.
 *
 * 한 응답에 플레이어·클럽이 수십~수백 개 들어가므로 id 마다 조회하지 않고 유형의 모든 행을 한 번에 읽는다.
 * 유형당 행은 천 개 남짓이다. 호출하는 쪽은 캐시 래퍼([BrawlStarsImageRepositoryWithCache])를 쓴다.
 */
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
