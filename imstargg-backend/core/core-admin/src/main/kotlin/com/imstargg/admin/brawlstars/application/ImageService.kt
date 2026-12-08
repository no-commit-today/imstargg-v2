package com.imstargg.admin.brawlstars.application

import com.imstargg.admin.brawlstars.controller.response.ImageResponse
import com.imstargg.admin.brawlstars.controller.response.UnregisteredImagesResponse
import com.imstargg.admin.brawlstars.domain.ImageUpdate
import com.imstargg.admin.brawlstars.implement.CloudFrontProperties
import com.imstargg.admin.brawlstars.implement.ImageStorageService
import com.imstargg.admin.brawlstars.implement.ImageTargetReader
import com.imstargg.admin.brawlstars.implement.deleteAfterCommit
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
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "브롤러 프레스티지 아이콘 등록은 중단되었습니다.")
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
        if (type !in ImageTargetReader.TARGET_TYPES) {
            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "미등록 조회는 ${ImageTargetReader.TARGET_TYPES.joinToString()} 유형만 받습니다.",
            )
        }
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
