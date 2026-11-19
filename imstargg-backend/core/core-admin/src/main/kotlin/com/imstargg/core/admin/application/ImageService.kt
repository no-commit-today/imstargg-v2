package com.imstargg.core.admin.application

import com.imstargg.core.admin.config.CloudFrontProperties
import com.imstargg.core.admin.response.ImageResponse
import com.imstargg.core.admin.response.UnregisteredImagesResponse
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate

/**
 * 유형과 id 로 이미지를 올리고 등록한다. 부모 엔티티가 없는 유형(플레이어 아이콘, 클럽 배지)과
 * 수집 결과물의 묶음 올리기가 이 길을 쓴다.
 *
 * 스토리지 업로드를 DB 트랜잭션 밖에서 먼저 하고, 행은 짧은 트랜잭션으로 바꾼다. 브롤러·기어·이벤트 서비스의
 * `doUpdateImage` 는 업로드를 트랜잭션 안에서 한다. 묶음 올리기는 이 호출을 천 번 넘게 하므로, 외부 호출이
 * 커넥션을 붙잡지 않게 순서를 달리했다. 업로드 뒤에 행 바꾸기가 실패하면 등록되지 않은 파일이 스토리지에 남고,
 * 같은 키로 다시 올리면 덮인다.
 */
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
            // 확장자가 바뀌어 키가 달라졌을 때만 온다. 트랜잭션이 끝난 뒤라 바로 지우고, 실패는 경고로만 남긴다.
            imageStorageService.deleteAfterCommit(previousStoredName)
        }
    }

    fun findAll(type: BrawlStarsImageType): List<ImageResponse> =
        imageJpaRepository
            .findAllByTypeIn(listOf(type))
            .sortedBy { it.brawlStarsId }
            .map { ImageResponse(it.brawlStarsId, "${cloudFrontProperties.baseUrl}/${it.storedName}") }

    /** 등록 대상 가운데 이 유형으로 등록되지 않은 id. `ImageTargetReader.TARGET_TYPES` 의 유형만 받는다. */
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
