package com.imstargg.core.admin.application

import com.imstargg.core.admin.config.CloudFrontProperties
import com.imstargg.core.admin.response.BrawlerPrestigeBadgeKey
import com.imstargg.core.admin.response.BrawlerPrestigeBadgeResponse
import com.imstargg.core.admin.response.UnregisteredBrawlerPrestigeBadgesResponse
import com.imstargg.core.enums.BrawlerPrestigeBadgeTier
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException

@Service
class BrawlerPrestigeBadgeService(
    private val images: BrawlStarsImageJpaRepository,
    private val brawlers: BrawlerJpaRepository,
    private val storage: ImageStorageService,
    private val cloudFront: CloudFrontProperties,
) {
    fun findAll(brawlStarsId: Long?): List<BrawlerPrestigeBadgeResponse> {
        val types = BrawlStarsImageType.prestigeBadgeTypes
        val rows =
            if (brawlStarsId == null) {
                images.findAllByTypeIn(types)
            } else {
                images.findAllByTypeInAndBrawlStarsIdIn(types, listOf(brawlStarsId))
            }
        return rows
            .map {
                BrawlerPrestigeBadgeResponse(
                    brawlStarsId = it.brawlStarsId,
                    badgeTier = checkNotNull(it.type.prestigeBadgeTier),
                    imageUrl = "${cloudFront.baseUrl}/${it.storedName}",
                )
            }.sortedWith(compareBy({ it.brawlStarsId }, { it.badgeTier }))
    }

    fun findUnregistered(): UnregisteredBrawlerPrestigeBadgesResponse {
        val targetIds = brawlers.findActiveBrawlStarsIds()
        val registered =
            images
                .findAllByTypeInAndBrawlStarsIdIn(BrawlStarsImageType.prestigeBadgeTypes, targetIds)
                .mapTo(mutableSetOf()) { BrawlerPrestigeBadgeKey(it.brawlStarsId, checkNotNull(it.type.prestigeBadgeTier)) }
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
        val type =
            BrawlStarsImageType.forPrestigeBadgeTier(badgeTier)
                ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "지원하지 않는 배지 티어입니다.")
        // 첫 등록 시에는 아직 잠글 배지 행이 없어 브롤러를 잠근다. 같은 키의 저장과 등록이 함께 직렬화된다.
        brawlers.findActiveForUpdate(brawlStarsId) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "활성 브롤러를 찾을 수 없습니다.")
        val existing = images.findByTypeAndBrawlStarsId(type, brawlStarsId)
        if (existing != null && !overwrite) return false
        val badge =
            existing ?: images.saveAndFlush(
                BrawlStarsImageEntity(
                    type = type,
                    brawlStarsId = brawlStarsId,
                    storedName = BrawlStarsImageEntity.storedName(type = type, brawlStarsId = brawlStarsId, ext = "png"),
                ),
            )
        storage.upload(key = badge.storedName, inputStream = png.inputStream(), contentType = "image/png")
        return true
    }
}
