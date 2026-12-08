package com.imstargg.admin.brawlstars.controller

import com.imstargg.admin.brawlstars.application.ImageService
import com.imstargg.admin.brawlstars.controller.response.ImageResponse
import com.imstargg.admin.brawlstars.controller.response.UnregisteredImagesResponse
import com.imstargg.admin.brawlstars.controller.support.toImageUpdate
import com.imstargg.admin.brawlstars.implement.ImageTargetReader
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RequestPart
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile
import org.springframework.web.server.ResponseStatusException

@RestController
class ImageController(
    private val imageService: ImageService,
) {
    @PutMapping("/images/{type}/{brawlStarsId}")
    fun updateImage(
        @PathVariable type: BrawlStarsImageType,
        @PathVariable brawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        imageService.updateImage(type, brawlStarsId, file.toImageUpdate())
        return ResponseEntity.ok().build()
    }

    @GetMapping("/images")
    fun getAll(
        @RequestParam type: BrawlStarsImageType,
    ): ResponseEntity<List<ImageResponse>> = ResponseEntity.ok(imageService.findAll(type))

    @GetMapping("/images/unregistered")
    fun getUnregistered(
        @RequestParam type: BrawlStarsImageType,
    ): ResponseEntity<UnregisteredImagesResponse> {
        if (type !in ImageTargetReader.TARGET_TYPES) {
            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "미등록 조회는 ${ImageTargetReader.TARGET_TYPES.joinToString()} 유형만 받습니다.",
            )
        }
        return ResponseEntity.ok(imageService.findUnregistered(type))
    }
}
