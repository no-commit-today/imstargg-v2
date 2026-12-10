package com.imstargg.admin.brawlstars.controller

import com.imstargg.admin.brawlstars.application.BattleEventService
import com.imstargg.admin.brawlstars.application.collection.CollectionEventModeService
import com.imstargg.admin.brawlstars.controller.request.BattleEventModeRegisterRequest
import com.imstargg.admin.brawlstars.controller.request.MessagesUpdateRequest
import com.imstargg.admin.brawlstars.controller.response.BattleEventModeResponse
import com.imstargg.admin.brawlstars.controller.support.toImageUpload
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
class BattleEventModeController(
    private val battleEventService: BattleEventService,
    private val collectionEventModeService: CollectionEventModeService,
) {
    @GetMapping("/event-modes")
    fun getAll(): ResponseEntity<List<BattleEventModeResponse>> {
        val types = collectionEventModeService.findAllTypes()
        return ResponseEntity.ok(
            battleEventService.findAllModes().map {
                BattleEventModeResponse(
                    brawlStarsId = it.brawlStarsId,
                    brawlStarsName = it.brawlStarsName,
                    names = it.names,
                    iconImageUrl = it.iconImageUrl,
                    collectionType = types[it.brawlStarsId],
                )
            },
        )
    }

    @PostMapping("/event-modes")
    fun register(
        @RequestBody request: BattleEventModeRegisterRequest,
    ): ResponseEntity<Unit> {
        battleEventService.registerMode(
            brawlStarsId = request.brawlStarsId,
            brawlStarsName = request.brawlStarsName,
            messages = request.messages,
        )
        return ResponseEntity.ok().build()
    }

    @PutMapping("/event-modes/{brawlStarsId}/messages")
    fun updateMessages(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: MessagesUpdateRequest,
    ): ResponseEntity<Unit> {
        battleEventService.updateModeMessages(brawlStarsId, request.messages)
        return ResponseEntity.ok().build()
    }

    @PutMapping("/event-modes/{brawlStarsId}/image")
    fun uploadImage(
        @PathVariable brawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        battleEventService.uploadModeImage(brawlStarsId, file.toImageUpload())
        return ResponseEntity.ok().build()
    }
}
