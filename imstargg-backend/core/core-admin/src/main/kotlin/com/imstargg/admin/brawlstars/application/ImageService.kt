package com.imstargg.admin.brawlstars.application

import com.imstargg.admin.brawlstars.domain.Image
import com.imstargg.admin.brawlstars.domain.ImageUpload
import com.imstargg.admin.brawlstars.domain.UnregisteredImages
import com.imstargg.admin.brawlstars.implement.CloudFrontProperties
import com.imstargg.admin.brawlstars.implement.ImageTargetReader
import com.imstargg.admin.brawlstars.implement.ImageUploader
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException

@Service
class ImageService(
    private val imageJpaRepository: BrawlStarsImageJpaRepository,
    private val imageUploader: ImageUploader,
    private val imageTargetReader: ImageTargetReader,
    private val cloudFrontProperties: CloudFrontProperties,
) {
    fun uploadImage(
        type: BrawlStarsImageType,
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        if (type == BrawlStarsImageType.BATTLE_EVENT_MAP) {
            imageTargetReader.requireBattleEvent(brawlStarsId)
        }
        if (type == BrawlStarsImageType.BRAWLER_PRESTIGE_ICON) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "브롤러 프레스티지 아이콘 등록은 중단되었습니다.")
        }
        imageUploader.upload(type = type, brawlStarsId = brawlStarsId, upload = upload)
    }

    fun findAll(type: BrawlStarsImageType): List<Image> =
        imageJpaRepository
            .findAllByTypeIn(listOf(type))
            .sortedBy { it.brawlStarsId }
            .map { Image(it.brawlStarsId, cloudFrontProperties.imageUrl(it.storedName)) }

    fun findUnregistered(type: BrawlStarsImageType): UnregisteredImages {
        if (type !in ImageTargetReader.TARGET_TYPES) {
            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "미등록 조회는 ${ImageTargetReader.TARGET_TYPES.joinToString()} 유형만 받습니다.",
            )
        }
        val targetIds = imageTargetReader.findTargetIds(type)
        val registeredIds = imageJpaRepository.findAllByTypeIn(listOf(type)).map { it.brawlStarsId }.toSet()
        val unregisteredIds = (targetIds - registeredIds).sorted()
        return UnregisteredImages(
            targetCount = targetIds.size,
            registeredCount = targetIds.size - unregisteredIds.size,
            unregisteredBrawlStarsIds = unregisteredIds,
        )
    }
}
