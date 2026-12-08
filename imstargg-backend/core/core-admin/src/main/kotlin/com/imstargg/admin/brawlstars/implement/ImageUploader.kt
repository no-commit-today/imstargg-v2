package com.imstargg.admin.brawlstars.implement

import com.imstargg.admin.brawlstars.domain.ImageUpload
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import org.springframework.stereotype.Component
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate

/**
 * 관리자 이미지 업로드의 한 절차: 저장소에 올리기 → 짧은 트랜잭션에서 행 바꾸기 → 커밋 뒤 옛 파일 지우기.
 *
 * 저장소에 올리는 일은 트랜잭션 밖에서 하므로 트랜잭션 없이 부른다. 행을 바꾸다 실패하면 예외를 그대로 올리고
 * 올린 파일은 지우지 않는다 — 확장자가 같으면 새 키가 옛 키와 같아 살아 있는 이미지를 지우게 된다.
 * 행은 지운 뒤 flush 하고 새로 저장해 (유형, ID) 유니크 인덱스에 걸리지 않는다.
 */
@Component
class ImageUploader(
    private val imageJpaRepository: BrawlStarsImageJpaRepository,
    private val imageStorage: ImageStorage,
    transactionManager: PlatformTransactionManager,
) {
    private val transactionTemplate = TransactionTemplate(transactionManager)

    fun upload(
        type: BrawlStarsImageType,
        brawlStarsId: Long,
        upload: ImageUpload,
    ) {
        val storedName = BrawlStarsImageEntity.storedName(type = type, brawlStarsId = brawlStarsId, ext = upload.ext)
        imageStorage.upload(
            key = storedName,
            inputStream = upload.inputStream,
            contentType = upload.contentType,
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
            imageStorage.deleteAfterCommit(previousStoredName)
        }
    }
}
