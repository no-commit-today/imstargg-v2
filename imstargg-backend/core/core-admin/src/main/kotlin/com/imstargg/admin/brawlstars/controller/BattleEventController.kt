package com.imstargg.admin.brawlstars.controller

import com.imstargg.admin.brawlstars.application.BattleEventService
import com.imstargg.admin.brawlstars.application.ImageService
import com.imstargg.admin.brawlstars.controller.request.BattleEventCreateRequest
import com.imstargg.admin.brawlstars.controller.request.MessagesUpdateRequest
import com.imstargg.admin.brawlstars.controller.response.BattleEventResponse
import com.imstargg.admin.brawlstars.controller.support.toImageUpdate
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
    fun getAll(): ResponseEntity<List<BattleEventResponse>> =
        ResponseEntity.ok(
            battleEventService.findAllEvents().map {
                BattleEventResponse(
                    brawlStarsId = it.brawlStarsId,
                    modeBrawlStarsName = it.modeBrawlStarsName,
                    mapName = it.mapName,
                    mapNames = it.mapNames,
                    mapImageUrl = it.mapImageUrl,
                    createdAt = it.createdAt,
                )
            },
        )

    @PostMapping("/events")
    fun create(
        @RequestBody request: BattleEventCreateRequest,
    ): ResponseEntity<Unit> {
        battleEventService.createEvent(
            brawlStarsId = request.brawlStarsId,
            modeId = request.modeId,
            mapName = request.mapName,
            mapNames = request.mapNames,
        )
        return ResponseEntity.ok().build()
    }

    @PutMapping("/events/{brawlStarsId}/image")
    fun updateImage(
        @PathVariable brawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        imageService.updateImage(
            type = BrawlStarsImageType.BATTLE_EVENT_MAP,
            brawlStarsId = brawlStarsId,
            update = file.toImageUpdate(),
        )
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
