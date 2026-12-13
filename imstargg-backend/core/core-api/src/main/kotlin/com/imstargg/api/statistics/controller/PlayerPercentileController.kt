package com.imstargg.api.statistics.controller

import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.statistics.controller.query.PlayerPercentileQueryComposer
import com.imstargg.api.statistics.controller.response.PlayerPercentileResponse
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RestController

@RestController
class PlayerPercentileController(
    private val playerPercentileQueryComposer: PlayerPercentileQueryComposer,
) {
    @GetMapping("/v1/statistics/players/{tag}/percentile")
    fun getPercentile(
        @PathVariable tag: String,
    ): ResponseEntity<PlayerPercentileResponse> {
        val response = playerPercentileQueryComposer.getPercentile(BrawlStarsTag(tag))
        return ResponseEntity.ok(response)
    }
}
