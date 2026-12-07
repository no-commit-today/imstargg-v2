package com.imstargg.api.brawlstars.controller

import com.imstargg.api.brawlstars.application.BattleService
import com.imstargg.api.brawlstars.application.collection.CollectionEventModeService
import com.imstargg.api.brawlstars.controller.response.BattleResponse
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.support.OffsetLimitRequest
import com.imstargg.api.support.SliceResponse
import jakarta.validation.Valid
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.ModelAttribute
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RestController

@RestController
class BattleController(
    private val battleService: BattleService,
    private val collectionEventModeService: CollectionEventModeService,
) {
    @GetMapping("/v1/players/{tag}/battles")
    fun getPlayerBattles(
        @PathVariable tag: String,
        @Valid @ModelAttribute request: OffsetLimitRequest,
    ): ResponseEntity<SliceResponse<BattleResponse>> {
        val battles =
            battleService.getBattles(
                BrawlStarsTag(tag),
                request.toOffsetLimit(),
            )
        val collectionEventModeTypes = collectionEventModeService.getTypes()
        return ResponseEntity.ok(
            SliceResponse.from(battles.map { BattleResponse.of(it, collectionEventModeTypes) }),
        )
    }
}
