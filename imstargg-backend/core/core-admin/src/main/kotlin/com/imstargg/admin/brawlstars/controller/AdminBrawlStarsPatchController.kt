package com.imstargg.admin.brawlstars.controller

import com.imstargg.admin.brawlstars.application.AdminBrawlStarsPatchService
import com.imstargg.admin.brawlstars.controller.request.BrawlStarsPatchRegisterRequest
import com.imstargg.admin.brawlstars.controller.request.BrawlStarsPatchUpdateRequest
import com.imstargg.admin.brawlstars.controller.response.BrawlStarsPatchListResponse
import com.imstargg.admin.brawlstars.controller.response.BrawlStarsPatchResponse
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController

@RestController
class AdminBrawlStarsPatchController(
    private val service: AdminBrawlStarsPatchService,
) {
    @GetMapping("/patches")
    fun list(): ResponseEntity<BrawlStarsPatchListResponse> {
        val window = service.getRegistrationWindow()
        return ResponseEntity.ok(
            BrawlStarsPatchListResponse(
                today = window.today,
                earliestRegistrableDate = window.earliestRegistrableDate,
                patches = service.findAll().map(BrawlStarsPatchResponse::of),
            ),
        )
    }

    @PostMapping("/patches")
    fun register(
        @RequestBody request: BrawlStarsPatchRegisterRequest,
    ): ResponseEntity<BrawlStarsPatchResponse> =
        ResponseEntity.ok(BrawlStarsPatchResponse.of(service.register(patchDate = request.patchDate, memo = request.memo)))

    @PutMapping("/patches/{id}")
    fun update(
        @PathVariable id: Long,
        @RequestBody request: BrawlStarsPatchUpdateRequest,
    ): ResponseEntity<Unit> {
        service.update(id = id, patchDate = request.patchDate, memo = request.memo)
        return ResponseEntity.noContent().build()
    }

    @DeleteMapping("/patches/{id}")
    fun delete(
        @PathVariable id: Long,
    ): ResponseEntity<Unit> {
        service.delete(id)
        return ResponseEntity.noContent().build()
    }
}
