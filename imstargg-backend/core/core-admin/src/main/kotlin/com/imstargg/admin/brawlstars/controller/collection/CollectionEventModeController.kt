package com.imstargg.admin.brawlstars.controller.collection

import com.imstargg.admin.brawlstars.application.collection.CollectionEventModeService
import com.imstargg.admin.brawlstars.controller.collection.request.CollectionEventModeTypeUpdateRequest
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController

@RestController
class CollectionEventModeController(
    private val collectionEventModeService: CollectionEventModeService,
) {
    @PutMapping("/event-modes/{brawlStarsId}/collection-type")
    fun updateType(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: CollectionEventModeTypeUpdateRequest,
    ): ResponseEntity<Unit> {
        collectionEventModeService.updateType(brawlStarsId, request.type)
        return ResponseEntity.ok().build()
    }
}
