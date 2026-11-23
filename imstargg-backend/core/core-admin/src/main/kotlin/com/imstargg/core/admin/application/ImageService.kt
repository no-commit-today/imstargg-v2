package com.imstargg.core.admin.application

import com.imstargg.core.admin.config.CloudFrontProperties
import com.imstargg.core.admin.response.ImageResponse
import com.imstargg.core.admin.response.UnregisteredImagesResponse
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.server.ResponseStatusException

@Service
class ImageService(
    private val imageJpaRepository: BrawlStarsImageJpaRepository,
    private val imageStorageService: ImageStorageService,
    private val imageTargetReader: ImageTargetReader,
    private val cloudFrontProperties: CloudFrontProperties,
    transactionManager: PlatformTransactionManager,
) {
    private val transactionTemplate = TransactionTemplate(transactionManager)

    fun updateImage(
        type: BrawlStarsImageType,
        brawlStarsId: Long,
        update: ImageUpdate,
    ) {
        if (type == BrawlStarsImageType.BATTLE_EVENT_MAP) {
            imageTargetReader.requireBattleEvent(brawlStarsId)
        }
        if (type == BrawlStarsImageType.BRAWLER_PRESTIGE_ICON) {
            imageTargetReader.requireActiveBrawler(brawlStarsId)
            if (update.ext != "webp" || update.contentType != "image/webp") {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "팬 키트에서 받은 WebP 아이콘을 올려 주세요.")
            }
        }
        val storedName = BrawlStarsImageEntity.storedName(type = type, brawlStarsId = brawlStarsId, ext = update.ext)
        imageStorageService.upload(
            key = storedName,
            inputStream = update.inputStream,
            contentType = update.contentType,
        )
        val previousStoredName =
            transactionTemplate.execute {
                val existing = imageJpaRepository.findByTypeAndBrawlStarsId(type, brawlStarsId)
                imageJpaRepository.deleteByTypeAndBrawlStarsId(type, brawlStarsId)
                imageJpaRepository.flush()
                imageJpaRepository.save(
                    BrawlStarsImageEntity(type = type, brawlStarsId = brawlStarsId, storedName = storedName),
                )
                existing?.storedName
            }
        if (previousStoredName != null && previousStoredName != storedName) {
            imageStorageService.deleteAfterCommit(previousStoredName)
        }
    }

    fun findAll(type: BrawlStarsImageType): List<ImageResponse> =
        imageJpaRepository
            .findAllByTypeIn(listOf(type))
            .sortedBy { it.brawlStarsId }
            .map { ImageResponse(it.brawlStarsId, "${cloudFrontProperties.baseUrl}/${it.storedName}") }

    fun findUnregistered(type: BrawlStarsImageType): UnregisteredImagesResponse {
        val targetIds = imageTargetReader.findTargetIds(type)
        val registeredIds = imageJpaRepository.findAllByTypeIn(listOf(type)).map { it.brawlStarsId }.toSet()
        val unregisteredIds = (targetIds - registeredIds).sorted()
        return UnregisteredImagesResponse(
            type = type,
            targetCount = targetIds.size,
            registeredCount = targetIds.size - unregisteredIds.size,
            unregisteredBrawlStarsIds = unregisteredIds,
        )
    }
}
