package com.imstargg.admin.brawlstars.controller

import com.imstargg.admin.brawlstars.application.GearService
import com.imstargg.admin.brawlstars.controller.request.GearRegisterRequest
import com.imstargg.admin.brawlstars.controller.request.MessagesUpdateRequest
import com.imstargg.admin.brawlstars.controller.response.GearResponse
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
class GearController(
    private val gearService: GearService,
) {
    @GetMapping("/gears")
    fun getAll(): ResponseEntity<List<GearResponse>> = ResponseEntity.ok(gearService.findAll().map(GearResponse::of))

    @PostMapping("/gears")
    fun register(
        @RequestBody request: GearRegisterRequest,
    ): ResponseEntity<Unit> {
        gearService.registerGear(brawlStarsId = request.brawlStarsId, rarity = request.rarity, messages = request.messages)
        return ResponseEntity.ok().build()
    }

    @PutMapping("/gears/{brawlStarsId}/messages")
    fun updateMessages(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: MessagesUpdateRequest,
    ): ResponseEntity<Unit> {
        gearService.updateGearMessages(brawlStarsId, request.messages)
        return ResponseEntity.ok().build()
    }

    @PutMapping("/gears/{brawlStarsId}/image")
    fun uploadImage(
        @PathVariable brawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        gearService.uploadGearImage(brawlStarsId, file.toImageUpload())
        return ResponseEntity.ok().build()
    }
}
