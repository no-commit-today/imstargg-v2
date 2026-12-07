package com.imstargg.api.brawlstars.controller

import com.imstargg.api.brawlstars.controller.response.BrawlPassSeasonResponse
import com.imstargg.api.brawlstars.controller.response.RankedSeasonResponse
import com.imstargg.api.support.ListResponse
import com.imstargg.core.enums.BrawlPassSeason
import com.imstargg.core.enums.RankedSeason
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController
import java.time.Clock

@RestController
class SeasonController(
    private val clock: Clock,
) {
    @GetMapping("/v1/seasons/brawl-pass")
    fun brawlPass(): ResponseEntity<ListResponse<BrawlPassSeasonResponse>> =
        ResponseEntity.ok(
            ListResponse(BrawlPassSeason.all(clock).map(BrawlPassSeasonResponse::of)),
        )

    @GetMapping("/v1/seasons/ranked")
    fun ranked(): ResponseEntity<ListResponse<RankedSeasonResponse>> =
        ResponseEntity.ok(
            ListResponse(RankedSeason.V2.all(clock).map(RankedSeasonResponse::of)),
        )
}
