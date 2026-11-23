package com.imstargg.core.admin.application

import com.imstargg.core.admin.config.CloudFrontProperties
import com.imstargg.core.admin.response.BrawlerPrestigeBadgeKey
import com.imstargg.core.admin.response.BrawlerPrestigeBadgeResponse
import com.imstargg.core.admin.response.UnregisteredBrawlerPrestigeBadgesResponse
import com.imstargg.core.enums.BrawlerPrestigeBadgeTier
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerPrestigeBadgeEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerPrestigeBadgeJpaRepository
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException

@Service
class BrawlerPrestigeBadgeService(
    private val badges: BrawlerPrestigeBadgeJpaRepository,
    private val brawlers: BrawlerJpaRepository,
    private val storage: ImageStorageService,
    private val cloudFront: CloudFrontProperties,
) {
    fun findAll(brawlStarsId: Long?): List<BrawlerPrestigeBadgeResponse> {
        val rows = if (brawlStarsId == null) badges.findAll() else badges.findAllByBrawlStarsIdIn(listOf(brawlStarsId))
        return rows.sortedWith(compareBy({ it.brawlStarsId }, { it.badgeTier })).map {
            BrawlerPrestigeBadgeResponse(
                brawlStarsId = it.brawlStarsId,
                badgeTier = it.badgeTier,
                imageUrl = "${cloudFront.baseUrl}/${it.storedName}",
            )
        }
    }

    fun findUnregistered(): UnregisteredBrawlerPrestigeBadgesResponse {
        val targetIds = brawlers.findActiveBrawlStarsIds()
        val registered = badges.findAllByBrawlStarsIdIn(targetIds).map { BrawlerPrestigeBadgeKey(it.brawlStarsId, it.badgeTier) }.toSet()
        val targets = targetIds.flatMap { id -> BrawlerPrestigeBadgeTier.supported.map { tier -> BrawlerPrestigeBadgeKey(id, tier) } }
        val missing = targets.filterNot { it in registered }
        return UnregisteredBrawlerPrestigeBadgesResponse(
            targetCount = targets.size,
            registeredCount = targets.size - missing.size,
            missing = missing,
        )
    }

    @Transactional(rollbackFor = [Exception::class])
    fun register(
        brawlStarsId: Long,
        badgeTier: Int,
        png: ByteArray,
        overwrite: Boolean,
    ): Boolean {
        if (badgeTier !in BrawlerPrestigeBadgeTier.supported) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "지원하지 않는 배지 티어입니다.")
        }
        // 첫 등록 시에는 아직 잠글 배지 행이 없어 브롤러를 잠근다. 같은 키의 저장과 등록이 함께 직렬화된다.
        brawlers.findActiveForUpdate(brawlStarsId) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "활성 브롤러를 찾을 수 없습니다.")
        val existing = badges.findByBrawlStarsIdAndBadgeTier(brawlStarsId, badgeTier)
        if (existing != null && !overwrite) return false
        val badge = existing ?: badges.saveAndFlush(BrawlerPrestigeBadgeEntity(brawlStarsId, badgeTier))
        storage.upload(key = badge.storedName, inputStream = png.inputStream(), contentType = "image/png")
        return true
    }
}
