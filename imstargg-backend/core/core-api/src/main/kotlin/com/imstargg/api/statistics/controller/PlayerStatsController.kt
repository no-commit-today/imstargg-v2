package com.imstargg.api.statistics.controller

import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.statistics.controller.query.PlayerStatsQueryComposer
import com.imstargg.api.statistics.controller.response.PlayerBrawlerRoleStatsResponse
import com.imstargg.api.statistics.controller.response.PlayerBrawlerStatsResponse
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.core.enums.BrawlPassSeason
import com.imstargg.core.enums.RankedSeason
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.time.Clock

@RestController
class PlayerStatsController(
    private val playerStatsQueryComposer: PlayerStatsQueryComposer,
    private val clock: Clock,
) {
    @GetMapping("/v1/statistics/players/{tag}/brawler/ranked")
    fun getRankedBrawlerStats(
        @PathVariable tag: String,
        @RequestParam(required = false) seasonNumber: Int?,
    ): ResponseEntity<PlayerBrawlerStatsResponse> {
        val season =
            BrawlPassSeason.resolve(seasonNumber, clock)
                ?: throw CoreException(ErrorType.INVALID_REQUEST, "seasonNumber=$seasonNumber")
        val response = playerStatsQueryComposer.getRankedBrawlerStats(BrawlStarsTag(tag), season)
        return ResponseEntity.ok(response)
    }

    @GetMapping("/v1/statistics/players/{tag}/brawler/solo-ranked")
    fun getSoloRankedBrawlerStats(
        @PathVariable tag: String,
        @RequestParam(required = false) seasonId: Int?,
    ): ResponseEntity<PlayerBrawlerStatsResponse> {
        val season =
            RankedSeason.resolve(seasonId, clock)
                ?: throw CoreException(ErrorType.INVALID_REQUEST, "seasonId=$seasonId")
        val response = playerStatsQueryComposer.getSoloRankedBrawlerStats(BrawlStarsTag(tag), season)
        return ResponseEntity.ok(response)
    }

    @GetMapping("/v1/statistics/players/{tag}/brawler-role/ranked")
    fun getRankedBrawlerRoleStats(
        @PathVariable tag: String,
        @RequestParam(required = false) seasonNumber: Int?,
    ): ResponseEntity<PlayerBrawlerRoleStatsResponse> {
        val season =
            BrawlPassSeason.resolve(seasonNumber, clock)
                ?: throw CoreException(ErrorType.INVALID_REQUEST, "seasonNumber=$seasonNumber")
        val response = playerStatsQueryComposer.getRankedBrawlerRoleStats(BrawlStarsTag(tag), season)
        return ResponseEntity.ok(response)
    }

    @GetMapping("/v1/statistics/players/{tag}/brawler-role/solo-ranked")
    fun getSoloRankedBrawlerRoleStats(
        @PathVariable tag: String,
        @RequestParam(required = false) seasonId: Int?,
    ): ResponseEntity<PlayerBrawlerRoleStatsResponse> {
        val season =
            RankedSeason.resolve(seasonId, clock)
                ?: throw CoreException(ErrorType.INVALID_REQUEST, "seasonId=$seasonId")
        val response = playerStatsQueryComposer.getSoloRankedBrawlerRoleStats(BrawlStarsTag(tag), season)
        return ResponseEntity.ok(response)
    }
}
