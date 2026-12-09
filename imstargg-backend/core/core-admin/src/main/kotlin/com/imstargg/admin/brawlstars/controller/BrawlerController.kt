package com.imstargg.admin.brawlstars.controller

import com.imstargg.admin.brawlstars.application.BrawlerService
import com.imstargg.admin.brawlstars.controller.request.BrawlerCreateRequest
import com.imstargg.admin.brawlstars.controller.request.BrawlerGearsUpdateRequest
import com.imstargg.admin.brawlstars.controller.request.BrawlerSubItemCreateRequest
import com.imstargg.admin.brawlstars.controller.request.BuffyCreateRequest
import com.imstargg.admin.brawlstars.controller.request.MessagesUpdateRequest
import com.imstargg.admin.brawlstars.controller.response.BrawlerDetailResponse
import com.imstargg.admin.brawlstars.controller.response.BrawlerResponse
import com.imstargg.admin.brawlstars.controller.support.toImageUpdate
import com.imstargg.core.enums.BuffyType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestPart
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile

@RestController
class BrawlerController(
    private val brawlerService: BrawlerService,
) {
    @GetMapping("/brawlers")
    fun getAll(): ResponseEntity<List<BrawlerResponse>> = ResponseEntity.ok(brawlerService.findAll().map(BrawlerResponse::of))

    @GetMapping("/brawlers/{brawlStarsId}")
    fun getDetail(
        @PathVariable brawlStarsId: Long,
    ): ResponseEntity<BrawlerDetailResponse> {
        val brawler =
            brawlerService.findDetail(brawlStarsId)
                ?: return ResponseEntity.notFound().build()
        return ResponseEntity.ok(BrawlerDetailResponse.of(brawler))
    }

    @PostMapping("/brawlers")
    fun create(
        @RequestBody request: BrawlerCreateRequest,
    ): ResponseEntity<Unit> {
        brawlerService.createBrawler(
            brawlStarsId = request.brawlStarsId,
            rarity = request.rarity,
            role = request.role,
            names = request.names,
            gearBrawlStarsIds = request.gearBrawlStarsIds,
        )
        return ResponseEntity.ok().build()
    }

    @PutMapping("/brawlers/{brawlStarsId}/messages")
    fun updateMessages(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: MessagesUpdateRequest,
    ): ResponseEntity<Unit> {
        brawlerService.updateBrawlerMessages(brawlStarsId, request.messages)
        return ResponseEntity.ok().build()
    }

    @PutMapping("/brawlers/{brawlStarsId}/image")
    fun updateImage(
        @PathVariable brawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        brawlerService.updateBrawlerImage(brawlStarsId, file.toImageUpdate())
        return ResponseEntity.ok().build()
    }

    @PostMapping("/brawlers/{brawlStarsId}/buffies")
    fun createBuffy(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: BuffyCreateRequest,
    ): ResponseEntity<Unit> {
        brawlerService.createBuffy(brawlStarsId, request.type)
        return ResponseEntity.ok().build()
    }

    @PutMapping("/brawlers/{brawlStarsId}/buffies/{buffyType}/image")
    fun updateBuffyImage(
        @PathVariable brawlStarsId: Long,
        @PathVariable buffyType: BuffyType,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        brawlerService.updateBuffyImage(
            brawlerBrawlStarsId = brawlStarsId,
            buffyType = buffyType,
            update = file.toImageUpdate(),
        )
        return ResponseEntity.ok().build()
    }

    @DeleteMapping("/brawlers/{brawlStarsId}/buffies/{buffyType}")
    fun deleteBuffy(
        @PathVariable brawlStarsId: Long,
        @PathVariable buffyType: BuffyType,
    ): ResponseEntity<Unit> {
        brawlerService.deleteBuffy(brawlStarsId, buffyType)
        return ResponseEntity.ok().build()
    }

    @PutMapping("/brawlers/{brawlStarsId}/gears")
    fun updateGears(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: BrawlerGearsUpdateRequest,
    ): ResponseEntity<Unit> {
        brawlerService.updateBrawlerGears(brawlStarsId, request.gearBrawlStarsIds)
        return ResponseEntity.ok().build()
    }

    @PostMapping("/brawlers/{brawlStarsId}/star-powers")
    fun createStarPower(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: BrawlerSubItemCreateRequest,
    ): ResponseEntity<Unit> {
        brawlerService.createStarPower(
            brawlerBrawlStarsId = brawlStarsId,
            brawlStarsId = request.brawlStarsId,
            names = request.names,
        )
        return ResponseEntity.ok().build()
    }

    @PutMapping("/brawlers/{brawlStarsId}/star-powers/{starPowerBrawlStarsId}/messages")
    fun updateStarPowerMessages(
        @PathVariable brawlStarsId: Long,
        @PathVariable starPowerBrawlStarsId: Long,
        @RequestBody request: MessagesUpdateRequest,
    ): ResponseEntity<Unit> {
        brawlerService.updateStarPowerMessages(starPowerBrawlStarsId, request.messages)
        return ResponseEntity.ok().build()
    }

    @PutMapping("/brawlers/{brawlStarsId}/star-powers/{starPowerBrawlStarsId}/image")
    fun updateStarPowerImage(
        @PathVariable brawlStarsId: Long,
        @PathVariable starPowerBrawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        brawlerService.updateStarPowerImage(starPowerBrawlStarsId, file.toImageUpdate())
        return ResponseEntity.ok().build()
    }

    @PostMapping("/brawlers/{brawlStarsId}/gadgets")
    fun createGadget(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: BrawlerSubItemCreateRequest,
    ): ResponseEntity<Unit> {
        brawlerService.createGadget(
            brawlerBrawlStarsId = brawlStarsId,
            brawlStarsId = request.brawlStarsId,
            names = request.names,
        )
        return ResponseEntity.ok().build()
    }

    @PutMapping("/brawlers/{brawlStarsId}/gadgets/{gadgetBrawlStarsId}/messages")
    fun updateGadgetMessages(
        @PathVariable brawlStarsId: Long,
        @PathVariable gadgetBrawlStarsId: Long,
        @RequestBody request: MessagesUpdateRequest,
    ): ResponseEntity<Unit> {
        brawlerService.updateGadgetMessages(gadgetBrawlStarsId, request.messages)
        return ResponseEntity.ok().build()
    }

    @PutMapping("/brawlers/{brawlStarsId}/gadgets/{gadgetBrawlStarsId}/image")
    fun updateGadgetImage(
        @PathVariable brawlStarsId: Long,
        @PathVariable gadgetBrawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        brawlerService.updateGadgetImage(gadgetBrawlStarsId, file.toImageUpdate())
        return ResponseEntity.ok().build()
    }

    @PostMapping("/brawlers/{brawlStarsId}/hyper-charges")
    fun createHyperCharge(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: BrawlerSubItemCreateRequest,
    ): ResponseEntity<Unit> {
        brawlerService.createHyperCharge(
            brawlerBrawlStarsId = brawlStarsId,
            brawlStarsId = request.brawlStarsId,
            names = request.names,
        )
        return ResponseEntity.ok().build()
    }

    @PutMapping("/brawlers/{brawlStarsId}/hyper-charges/{hyperChargeBrawlStarsId}/messages")
    fun updateHyperChargeMessages(
        @PathVariable brawlStarsId: Long,
        @PathVariable hyperChargeBrawlStarsId: Long,
        @RequestBody request: MessagesUpdateRequest,
    ): ResponseEntity<Unit> {
        brawlerService.updateHyperChargeMessages(hyperChargeBrawlStarsId, request.messages)
        return ResponseEntity.ok().build()
    }

    @PutMapping("/brawlers/{brawlStarsId}/hyper-charges/{hyperChargeBrawlStarsId}/image")
    fun updateHyperChargeImage(
        @PathVariable brawlStarsId: Long,
        @PathVariable hyperChargeBrawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        brawlerService.updateHyperChargeImage(hyperChargeBrawlStarsId, file.toImageUpdate())
        return ResponseEntity.ok().build()
    }
}
