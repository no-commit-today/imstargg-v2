package com.imstargg.core.admin.controller

import com.imstargg.core.admin.application.ImageService
import com.imstargg.core.admin.application.ImageTargetReader
import com.imstargg.core.admin.controller.support.toImageUpdate
import com.imstargg.core.admin.response.ImageResponse
import com.imstargg.core.admin.response.UnregisteredImagesResponse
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
        if (type.prestigeBadgeTier != null) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "브롤러 프레스티지 배지는 /brawler-prestige-badges에서 등록합니다.")
        }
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
