package com.imstargg.admin.brawlstars.controller

import com.imstargg.admin.brawlstars.application.AdminBrawlStarsApiSpecService
import com.imstargg.admin.brawlstars.controller.response.BrawlStarsApiSpecDetailResponse
import com.imstargg.admin.brawlstars.controller.response.BrawlStarsApiSpecListItemResponse
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RestController

@RestController
class AdminBrawlStarsApiSpecController(
    private val service: AdminBrawlStarsApiSpecService,
) {
    @GetMapping("/api-specs")
    fun list(): ResponseEntity<List<BrawlStarsApiSpecListItemResponse>> =
        ResponseEntity.ok(service.findAll().map(BrawlStarsApiSpecListItemResponse::of))

    @GetMapping("/api-specs/{id}")
    fun detail(
        @PathVariable id: Long,
    ): ResponseEntity<BrawlStarsApiSpecDetailResponse> =
        ResponseEntity.ok(
            service.getDetail(id).let { (entity, previous) ->
                BrawlStarsApiSpecDetailResponse.of(entity = entity, previous = previous)
            },
        )
}
