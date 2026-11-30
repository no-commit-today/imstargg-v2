package com.imstargg.core.api.controller.v1

import com.imstargg.core.api.controller.ListResponse
import com.imstargg.core.api.controller.v1.response.BrawlerResponse
import com.imstargg.core.api.controller.v1.response.BrawlerWithItemsResponse
import com.imstargg.core.application.brawlstars.BrawlerInfoService
import com.imstargg.core.application.brawlstars.BrawlerService
import com.imstargg.core.domain.brawlstars.BrawlStarsId
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

@RestController
class BrawlerController(
    private val brawlerService: BrawlerService,
    private val brawlerInfoService: BrawlerInfoService,
) {
    @GetMapping("/v1/brawlers")
    fun getBrawlers(): ResponseEntity<ListResponse<BrawlerResponse>> {
        val brawlers = brawlerService.getAll()
        return ResponseEntity.ok(
            ListResponse(brawlers.map { BrawlerResponse.of(it) }),
        )
    }

    @GetMapping("/v1/brawlers/{id}")
    fun getBrawler(
        @PathVariable id: Long,
    ): ResponseEntity<BrawlerWithItemsResponse> {
        val brawlerWithItems = brawlerService.getBrawlerWithItems(BrawlStarsId(id))
        return ResponseEntity.ok(BrawlerWithItemsResponse.of(brawlerWithItems))
    }

    @GetMapping("/v1/brawlers/{id}/info")
    fun getInfo(
        @PathVariable id: Long,
    ): Map<String, Any?> = brawlerInfoService.get(BrawlStarsId(id)).document

    @GetMapping("/v1/brawler/search")
    fun searchBrawlers(
        @RequestParam name: String,
    ): ResponseEntity<ListResponse<BrawlerResponse>> {
        val brawlers = brawlerService.search(name)
        return ResponseEntity.ok(
            ListResponse(brawlers.map { BrawlerResponse.of(it) }),
        )
    }
}
