package com.imstargg.admin.brawlstars.controller

import com.imstargg.admin.brawlstars.application.BrawlerQueryService
import com.imstargg.admin.brawlstars.application.BrawlerService
import com.imstargg.admin.brawlstars.controller.request.BrawlerGearsUpdateRequest
import com.imstargg.admin.brawlstars.controller.request.BrawlerRegisterRequest
import com.imstargg.admin.brawlstars.controller.request.BrawlerSubItemRegisterRequest
import com.imstargg.admin.brawlstars.controller.request.BuffyRegisterRequest
import com.imstargg.admin.brawlstars.controller.request.MessagesUpdateRequest
import com.imstargg.admin.brawlstars.controller.response.BrawlerDetailResponse
import com.imstargg.admin.brawlstars.controller.response.BrawlerResponse
import com.imstargg.admin.brawlstars.controller.support.toImageUpload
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
    private val brawlerQueryService: BrawlerQueryService,
    private val brawlerService: BrawlerService,
) {
    @GetMapping("/brawlers")
    fun getAll(): ResponseEntity<List<BrawlerResponse>> = ResponseEntity.ok(brawlerQueryService.findAll().map(BrawlerResponse::of))

    @GetMapping("/brawlers/{brawlStarsId}")
    fun getDetail(
        @PathVariable brawlStarsId: Long,
    ): ResponseEntity<BrawlerDetailResponse> {
        val brawler =
            brawlerQueryService.findDetail(brawlStarsId)
                ?: return ResponseEntity.notFound().build()
        return ResponseEntity.ok(BrawlerDetailResponse.of(brawler))
    }

    @PostMapping("/brawlers")
    fun register(
        @RequestBody request: BrawlerRegisterRequest,
    ): ResponseEntity<Unit> {
        brawlerService.registerBrawler(
            brawlStarsId = request.brawlStarsId,
            rarity = request.rarity,
            role = request.role,
            messages = request.messages,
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
    fun uploadImage(
        @PathVariable brawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        brawlerService.uploadBrawlerImage(brawlStarsId, file.toImageUpload())
        return ResponseEntity.ok().build()
    }

    @PostMapping("/brawlers/{brawlStarsId}/buffies")
    fun registerBuffy(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: BuffyRegisterRequest,
    ): ResponseEntity<Unit> {
        brawlerService.registerBuffy(brawlStarsId, request.type)
        return ResponseEntity.ok().build()
    }

    @PutMapping("/brawlers/{brawlStarsId}/buffies/{buffyType}/image")
    fun uploadBuffyImage(
        @PathVariable brawlStarsId: Long,
        @PathVariable buffyType: BuffyType,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        brawlerService.uploadBuffyImage(
            brawlerBrawlStarsId = brawlStarsId,
            buffyType = buffyType,
            upload = file.toImageUpload(),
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
    fun registerStarPower(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: BrawlerSubItemRegisterRequest,
    ): ResponseEntity<Unit> {
        brawlerService.registerStarPower(
            brawlerBrawlStarsId = brawlStarsId,
            brawlStarsId = request.brawlStarsId,
            messages = request.messages,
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
    fun uploadStarPowerImage(
        @PathVariable brawlStarsId: Long,
        @PathVariable starPowerBrawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        brawlerService.uploadStarPowerImage(starPowerBrawlStarsId, file.toImageUpload())
        return ResponseEntity.ok().build()
    }

    @PostMapping("/brawlers/{brawlStarsId}/gadgets")
    fun registerGadget(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: BrawlerSubItemRegisterRequest,
    ): ResponseEntity<Unit> {
        brawlerService.registerGadget(
            brawlerBrawlStarsId = brawlStarsId,
            brawlStarsId = request.brawlStarsId,
            messages = request.messages,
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
    fun uploadGadgetImage(
        @PathVariable brawlStarsId: Long,
        @PathVariable gadgetBrawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        brawlerService.uploadGadgetImage(gadgetBrawlStarsId, file.toImageUpload())
        return ResponseEntity.ok().build()
    }

    @PostMapping("/brawlers/{brawlStarsId}/hyper-charges")
    fun registerHyperCharge(
        @PathVariable brawlStarsId: Long,
        @RequestBody request: BrawlerSubItemRegisterRequest,
    ): ResponseEntity<Unit> {
        brawlerService.registerHyperCharge(
            brawlerBrawlStarsId = brawlStarsId,
            brawlStarsId = request.brawlStarsId,
            messages = request.messages,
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
    fun uploadHyperChargeImage(
        @PathVariable brawlStarsId: Long,
        @PathVariable hyperChargeBrawlStarsId: Long,
        @RequestPart("file") file: MultipartFile,
    ): ResponseEntity<Unit> {
        brawlerService.uploadHyperChargeImage(hyperChargeBrawlStarsId, file.toImageUpload())
        return ResponseEntity.ok().build()
    }
}
