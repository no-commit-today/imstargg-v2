package com.imstargg.admin.brawlstars.controller

import com.imstargg.admin.brawlstars.application.AdminBrawlStarsNewsArticleService
import com.imstargg.admin.brawlstars.controller.request.BrawlStarsNewsArticleTypeUpdateRequest
import com.imstargg.admin.brawlstars.controller.response.BrawlStarsNewsArticleDetailResponse
import com.imstargg.admin.brawlstars.controller.response.BrawlStarsNewsArticleListItemResponse
import com.imstargg.admin.brawlstars.controller.response.BrawlStarsNewsArticleVersionResponse
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController

@RestController
class AdminBrawlStarsNewsArticleController(
    private val service: AdminBrawlStarsNewsArticleService,
) {
    @GetMapping("/news-articles")
    fun list(): ResponseEntity<List<BrawlStarsNewsArticleListItemResponse>> =
        ResponseEntity.ok(service.findAll().map(BrawlStarsNewsArticleListItemResponse::of))

    @GetMapping("/news-articles/{id}")
    fun detail(
        @PathVariable id: Long,
    ): ResponseEntity<BrawlStarsNewsArticleDetailResponse> =
        ResponseEntity.ok(
            service.getDetail(id).let { (entity, previous) ->
                BrawlStarsNewsArticleDetailResponse.of(entity = entity, previous = previous)
            },
        )

    @GetMapping("/news-articles/{id}/versions")
    fun versions(
        @PathVariable id: Long,
    ): ResponseEntity<List<BrawlStarsNewsArticleVersionResponse>> =
        ResponseEntity.ok(service.findVersions(id).map(BrawlStarsNewsArticleVersionResponse::of))

    @PutMapping("/news-articles/{id}/type")
    fun updateType(
        @PathVariable id: Long,
        @RequestBody request: BrawlStarsNewsArticleTypeUpdateRequest,
    ): ResponseEntity<Unit> {
        service.updateType(id = id, type = request.type)
        return ResponseEntity.noContent().build()
    }
}
