package com.imstargg.admin.brawlstars.application

import com.imstargg.admin.brawlstars.controller.response.BrawlerInfoSummaryResponse
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerInfoEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerInfoJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import org.springframework.data.domain.Sort
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException

private const val GAME_VERSION_MAX_LENGTH = 45

@Service
class BrawlerInfoService(
    private val brawlerInfoJpaRepository: BrawlerInfoJpaRepository,
    private val brawlerJpaRepository: BrawlerJpaRepository,
) {
    /**
     * 브롤러의 정보 문서를 통째로 바꾼다. 문서는 겉(`brawlStarsId`, `documentVersion`, `gameVersion`, `level`)만 확인하고
     * 속은 읽지 않는다. 삭제 표시된 브롤러도 받는다.
     */
    @Transactional
    fun update(
        brawlStarsId: Long,
        document: Map<String, Any?>,
    ) {
        if (brawlerJpaRepository.findByBrawlStarsId(brawlStarsId) == null) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Brawler not found: brawlStarsId=$brawlStarsId")
        }
        if (document["brawlStarsId"].toWholeNumberOrNull() != brawlStarsId) {
            throw badRequest("brawlStarsId must equal $brawlStarsId")
        }
        val documentVersion =
            document["documentVersion"]
                .toWholeNumberOrNull()
                ?.takeIf { it in Int.MIN_VALUE..Int.MAX_VALUE }
                ?.toInt()
                ?: throw badRequest("documentVersion must be an integer")
        val gameVersion =
            (document["gameVersion"] as? String)
                ?.takeIf { it.isNotBlank() && it.length <= GAME_VERSION_MAX_LENGTH }
                ?: throw badRequest("gameVersion must be a non-blank string of at most $GAME_VERSION_MAX_LENGTH characters")
        if (document["level"] == null) {
            throw badRequest("level is required")
        }

        val existing = brawlerInfoJpaRepository.findByBrawlerBrawlStarsId(brawlStarsId)
        if (existing != null) {
            existing.update(document = document, documentVersion = documentVersion, gameVersion = gameVersion)
        } else {
            brawlerInfoJpaRepository.save(
                BrawlerInfoEntity(
                    brawlerBrawlStarsId = brawlStarsId,
                    document = document,
                    documentVersion = documentVersion,
                    gameVersion = gameVersion,
                ),
            )
        }
    }

    /** 저장된 문서를 그대로 돌려준다. 없으면 null 이다. */
    @Transactional(readOnly = true)
    fun find(brawlStarsId: Long): Map<String, Any?>? = brawlerInfoJpaRepository.findByBrawlerBrawlStarsId(brawlStarsId)?.document

    /** 문서가 있는 브롤러의 id 와 문서 판, 게임 버전을 브롤러 id 순으로 돌려준다. */
    @Transactional(readOnly = true)
    fun findAll(): List<BrawlerInfoSummaryResponse> =
        brawlerInfoJpaRepository.findAll(Sort.by("brawlerBrawlStarsId")).map {
            BrawlerInfoSummaryResponse(
                brawlStarsId = it.brawlerBrawlStarsId,
                documentVersion = it.documentVersion,
                gameVersion = it.gameVersion,
            )
        }

    /** JSON 의 정수는 크기에 따라 `Int` 나 `Long` 으로 온다. 소수나 글은 정수가 아니다. */
    private fun Any?.toWholeNumberOrNull(): Long? =
        when (this) {
            is Int -> toLong()
            is Long -> this
            else -> null
        }

    private fun badRequest(reason: String) = ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid brawler info document: $reason")
}
