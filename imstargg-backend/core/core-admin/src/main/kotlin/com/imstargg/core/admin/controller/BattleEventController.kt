package com.imstargg.core.admin.controller

import com.imstargg.core.admin.application.BattleEventService
import com.imstargg.core.admin.application.ImageService
import com.imstargg.core.admin.controller.support.toImageUpdate
import com.imstargg.core.admin.request.BattleEventCreateRequest
import com.imstargg.core.admin.request.MessagesUpdateRequest
import com.imstargg.core.admin.response.BattleEventResponse
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestPart
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile

@RestController
class BattleEventController(
    private val battleEventService: BattleEventService,
    private val imageService: ImageService,
) {
    @GetMapping("/events")
    fun getAll(): ResponseEntity<List<BattleEventResponse>> = ResponseEntity.ok(battleEventService.findAllEvents())

    @PostMapping("/events")
    fun create(
        @RequestBody request: BattleEventCreateRequest,
    ): ResponseEntity<Unit> {
        battleEventService.createEvent(request)
        return ResponseEntity.ok().build()
    }

    @PutMapping("/events/{brawlStarsId}/image")
    fun updateImage(
        @PathVariable brawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        imageService.updateImage(BrawlStarsImageType.BATTLE_EVENT_MAP, brawlStarsId, file.toImageUpdate())
        return ResponseEntity.ok().build()
    }

    @PutMapping("/events/{brawlStarsId}/messages")
    fun updateMessages(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: MessagesUpdateRequest,
    ): ResponseEntity<Unit> {
        battleEventService.updateEventMessages(brawlStarsId, request.messages)
        return ResponseEntity.ok().build()
    }
}
