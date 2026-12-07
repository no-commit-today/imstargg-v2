package com.imstargg.api.renewal.controller

import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.renewal.application.RenewalService
import com.imstargg.api.renewal.controller.response.RenewalResponse
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RestController
import java.time.Clock

@RestController
class RenewalController(
    private val renewalService: RenewalService,
    private val clock: Clock,
) {
    @GetMapping("/v1/players/{tag}/renewal")
    fun getPlayerRenewal(
        @PathVariable tag: String,
    ): ResponseEntity<RenewalResponse> {
        val renewal = renewalService.getPlayerRenewal(BrawlStarsTag(tag))
        val now = clock.instant()
        return ResponseEntity.ok(RenewalResponse.of(renewal, now))
    }

    @GetMapping("/v1/clubs/{tag}/renewal")
    fun getClubRenewal(
        @PathVariable tag: String,
    ): ResponseEntity<RenewalResponse> {
        val renewal = renewalService.getClubRenewal(BrawlStarsTag(tag))
        val now = clock.instant()
        return ResponseEntity.ok(RenewalResponse.of(renewal, now))
    }

    @PostMapping("/v1/players/{tag}/renewal")
    fun renewPlayer(
        @PathVariable tag: String,
    ): ResponseEntity<RenewalResponse> {
        val renewal = renewalService.renewPlayer(BrawlStarsTag(tag))
        val now = clock.instant()
        return ResponseEntity.ok(RenewalResponse.of(renewal, now))
    }

    @PostMapping("/v1/clubs/{tag}/renewal")
    fun renewClub(
        @PathVariable tag: String,
    ): ResponseEntity<RenewalResponse> {
        val renewal = renewalService.renewClub(BrawlStarsTag(tag))
        val now = clock.instant()
        return ResponseEntity.ok(RenewalResponse.of(renewal, now))
    }
}
