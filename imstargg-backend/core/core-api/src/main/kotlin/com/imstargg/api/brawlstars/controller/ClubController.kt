package com.imstargg.api.brawlstars.controller

import com.imstargg.api.brawlstars.application.ClubService
import com.imstargg.api.brawlstars.controller.response.ClubResponse
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.brawlstars.domain.player.ClubSearch
import com.imstargg.api.support.OffsetLimitRequest
import com.imstargg.api.support.SliceResponse
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.ModelAttribute
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

@RestController
class ClubController(
    private val clubService: ClubService,
) {
    @GetMapping("/v1/clubs/{tag}")
    fun getClub(
        @PathVariable tag: String,
    ): ResponseEntity<ClubResponse> {
        val club = clubService.get(BrawlStarsTag(tag))
        return ResponseEntity.ok(ClubResponse.of(club))
    }

    @GetMapping("/v1/club/search")
    fun searchClubs(
        @RequestParam @NotBlank q: String,
        @Valid @ModelAttribute offsetLimit: OffsetLimitRequest,
    ): ResponseEntity<SliceResponse<ClubResponse>> {
        val slice = clubService.search(ClubSearch.of(q), offsetLimit.toOffsetLimit())
        return ResponseEntity.ok(SliceResponse.from(slice.map { ClubResponse.of(it) }))
    }
}
