package com.imstargg.admin.brawlstars.controller

import com.imstargg.admin.brawlstars.application.ImageService
import com.imstargg.admin.brawlstars.controller.response.ImageResponse
import com.imstargg.admin.brawlstars.controller.response.UnregisteredImagesResponse
import com.imstargg.admin.brawlstars.controller.support.toImageUpload
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RequestPart
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile

@RestController
class ImageController(
    private val imageService: ImageService,
) {
    @PutMapping("/images/{type}/{brawlStarsId}")
    fun uploadImage(
        @PathVariable type: BrawlStarsImageType,
        @PathVariable brawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        imageService.uploadImage(
            type = type,
            brawlStarsId = brawlStarsId,
            upload = file.toImageUpload(),
        )
        return ResponseEntity.ok().build()
    }

    @GetMapping("/images")
    fun getAll(
        @RequestParam type: BrawlStarsImageType,
    ): ResponseEntity<List<ImageResponse>> =
        ResponseEntity.ok(
            imageService.findAll(type).map { ImageResponse(brawlStarsId = it.brawlStarsId, imageUrl = it.imageUrl) },
        )

    @GetMapping("/images/unregistered")
    fun getUnregistered(
        @RequestParam type: BrawlStarsImageType,
    ): ResponseEntity<UnregisteredImagesResponse> {
        val unregistered = imageService.findUnregistered(type)
        return ResponseEntity.ok(
            UnregisteredImagesResponse(
                type = type,
                targetCount = unregistered.targetCount,
                registeredCount = unregistered.registeredCount,
                unregisteredBrawlStarsIds = unregistered.unregisteredBrawlStarsIds,
            ),
        )
    }
}
