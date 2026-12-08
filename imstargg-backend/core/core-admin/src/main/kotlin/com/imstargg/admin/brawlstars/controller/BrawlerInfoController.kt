package com.imstargg.admin.brawlstars.controller

import com.imstargg.admin.brawlstars.application.BrawlerInfoService
import com.imstargg.admin.brawlstars.controller.response.BrawlerInfoSummaryResponse
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController

@RestController
class BrawlerInfoController(
    private val brawlerInfoService: BrawlerInfoService,
) {
    @GetMapping("/brawler-infos")
    fun getAll(): ResponseEntity<List<BrawlerInfoSummaryResponse>> =
        ResponseEntity.ok(
            brawlerInfoService.findAll().map {
                BrawlerInfoSummaryResponse(
                    brawlStarsId = it.brawlStarsId,
                    documentVersion = it.documentVersion,
                    gameVersion = it.gameVersion,
                )
            },
        )

    @GetMapping("/brawlers/{brawlStarsId}/info")
    fun get(
        @PathVariable brawlStarsId: Long,
    ): ResponseEntity<Map<String, Any?>> {
        val document =
            brawlerInfoService.find(brawlStarsId)
                ?: return ResponseEntity.notFound().build()
        return ResponseEntity.ok(document)
    }

    @PutMapping("/brawlers/{brawlStarsId}/info")
    fun update(
        @PathVariable brawlStarsId: Long,
        @RequestBody document: Map<String, Any?>,
    ): ResponseEntity<Unit> {
        brawlerInfoService.update(brawlStarsId, document)
        return ResponseEntity.ok().build()
    }
}
