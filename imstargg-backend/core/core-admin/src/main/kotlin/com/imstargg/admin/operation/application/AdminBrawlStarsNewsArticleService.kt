package com.imstargg.admin.operation.application

import com.imstargg.admin.operation.domain.AdminBrawlStarsNewsArticleSummary
import com.imstargg.admin.operation.implement.AdminBrawlStarsNewsArticleRepository
import com.imstargg.core.enums.operation.BrawlStarsNewsArticleType
import com.imstargg.infrastructure.db.core.operation.news.BrawlStarsNewsArticleEntity
import com.imstargg.infrastructure.db.core.operation.news.repository.BrawlStarsNewsArticleJpaRepository
import com.imstargg.infrastructure.db.core.operation.news.repository.findPrevious
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException

@Service
@Transactional(readOnly = true)
class AdminBrawlStarsNewsArticleService(
    private val brawlStarsNewsArticleJpaRepository: BrawlStarsNewsArticleJpaRepository,
    private val adminBrawlStarsNewsArticleRepository: AdminBrawlStarsNewsArticleRepository,
) {
    fun findAll(): List<AdminBrawlStarsNewsArticleSummary> = adminBrawlStarsNewsArticleRepository.findLastVersions()

    fun getDetail(id: Long): Pair<BrawlStarsNewsArticleEntity, BrawlStarsNewsArticleEntity?> {
        val entity = getEntity(id)
        val previous = brawlStarsNewsArticleJpaRepository.findPrevious(entity.link, beforeId = id)
        return entity to previous
    }

    fun findVersions(id: Long): List<AdminBrawlStarsNewsArticleSummary> =
        adminBrawlStarsNewsArticleRepository.findVersions(getEntity(id).link.articleKey)

    /** 같은 주소 키의 모든 판에 적용한다. 유형은 글의 성질이라 판마다 다르면 안 된다. */
    @Transactional
    fun updateType(
        id: Long,
        type: BrawlStarsNewsArticleType,
    ) {
        val entity = getEntity(id)
        brawlStarsNewsArticleJpaRepository
            .findAllByLinkArticleKeyOrderByIdAsc(entity.link.articleKey)
            .forEach { it.updateType(type) }
    }

    private fun getEntity(id: Long): BrawlStarsNewsArticleEntity =
        brawlStarsNewsArticleJpaRepository
            .findById(id)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "BrawlStarsNewsArticle not found: id=$id") }
}
