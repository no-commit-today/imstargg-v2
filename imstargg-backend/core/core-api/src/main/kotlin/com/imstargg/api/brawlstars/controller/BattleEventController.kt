package com.imstargg.api.brawlstars.controller

import com.imstargg.api.brawlstars.application.BattleEventService
import com.imstargg.api.brawlstars.application.collection.CollectionEventModeService
import com.imstargg.api.brawlstars.controller.response.BattleEventResponse
import com.imstargg.api.brawlstars.controller.response.RotationBattleEventResponse
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.support.ListResponse
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

@RestController
class BattleEventController(
    private val battleEventService: BattleEventService,
    private val collectionEventModeService: CollectionEventModeService,
) {
    @GetMapping("/v1/events/rotation")
    fun getRotationEvents(): ResponseEntity<ListResponse<RotationBattleEventResponse>> {
        val events = battleEventService.getCurrentRotationEvents()
        val collectionEventModeTypes = collectionEventModeService.getTypes()
        return ResponseEntity.ok(
            ListResponse(events.map { RotationBattleEventResponse.of(it, collectionEventModeTypes) }),
        )
    }

    @GetMapping("/v1/events/{id}")
    fun getEvent(
        @PathVariable id: Long,
    ): ResponseEntity<BattleEventResponse> {
        val event = battleEventService.get(BrawlStarsId(id))
        return ResponseEntity.ok(BattleEventResponse.of(event, collectionEventModeService.getTypes()))
    }

    @GetMapping("/v1/events/ranked")
    fun getRankedEvents(
        @RequestParam(required = false) seasonId: Int?,
    ): ResponseEntity<ListResponse<BattleEventResponse>> {
        val events = battleEventService.getRankedEvents(seasonId)
        val collectionEventModeTypes = collectionEventModeService.getTypes()
        return ResponseEntity.ok(
            ListResponse(events.map { BattleEventResponse.of(it, collectionEventModeTypes) }),
        )
    }

    @GetMapping("/v1/event/search")
    fun searchEvents(
        @RequestParam name: String,
    ): ResponseEntity<ListResponse<BattleEventResponse>> {
        val events = battleEventService.search(name)
        val collectionEventModeTypes = collectionEventModeService.getTypes()
        return ResponseEntity.ok(
            ListResponse(events.map { BattleEventResponse.of(it, collectionEventModeTypes) }),
        )
    }
}
