package com.imstargg.core.admin.controller

import com.imstargg.core.admin.application.BrawlerPrestigeBadgeService
import com.imstargg.core.admin.controller.support.readPng
import com.imstargg.core.admin.response.BrawlerPrestigeBadgeResponse
import com.imstargg.core.admin.response.UnregisteredBrawlerPrestigeBadgesResponse
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RequestPart
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile

@RestController
@RequestMapping("/brawler-prestige-badges")
class BrawlerPrestigeBadgeController(
    private val service: BrawlerPrestigeBadgeService,
) {
    @GetMapping
    fun getAll(
        @RequestParam(required = false) brawlStarsId: Long?,
    ): List<BrawlerPrestigeBadgeResponse> = service.findAll(brawlStarsId)

    @GetMapping("/unregistered")
    fun getUnregistered(): UnregisteredBrawlerPrestigeBadgesResponse = service.findUnregistered()

    @PutMapping("/{brawlStarsId}/{badgeTier}", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    fun register(
        @PathVariable brawlStarsId: Long,
        @PathVariable badgeTier: Int,
        @RequestPart("file") file: MultipartFile,
        @RequestParam(defaultValue = "false") overwrite: Boolean,
    ): ResponseEntity<Unit> {
        val stored = service.register(brawlStarsId = brawlStarsId, badgeTier = badgeTier, png = file.readPng(), overwrite = overwrite)
        return if (stored) ResponseEntity.ok().build() else ResponseEntity.noContent().build()
    }
}
