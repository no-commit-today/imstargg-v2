package com.imstargg.api.statistics.controller

import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.statistics.controller.query.PlayerStatisticsQueryComposer
import com.imstargg.api.statistics.controller.response.PlayerBrawlerRoleStatisticsResponse
import com.imstargg.api.statistics.controller.response.PlayerBrawlerStatisticsResponse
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
class PlayerStatisticsController(
    private val playerStatisticsQueryComposer: PlayerStatisticsQueryComposer,
    private val clock: Clock,
) {
    @GetMapping("/v1/statistics/players/{tag}/brawler/ranked")
    fun getRankedBrawlerStatistics(
        @PathVariable tag: String,
        @RequestParam(required = false) seasonNumber: Int?,
    ): ResponseEntity<PlayerBrawlerStatisticsResponse> {
        val season =
            BrawlPassSeason.resolve(seasonNumber, clock)
                ?: throw CoreException(ErrorType.INVALID_REQUEST, "seasonNumber=$seasonNumber")
        val response = playerStatisticsQueryComposer.getRankedBrawlerStatistics(BrawlStarsTag(tag), season)
        return ResponseEntity.ok(response)
    }

    @GetMapping("/v1/statistics/players/{tag}/brawler/solo-ranked")
    fun getSoloRankedBrawlerStatistics(
        @PathVariable tag: String,
        @RequestParam(required = false) seasonId: Int?,
    ): ResponseEntity<PlayerBrawlerStatisticsResponse> {
        val season =
            RankedSeason.resolve(seasonId, clock)
                ?: throw CoreException(ErrorType.INVALID_REQUEST, "seasonId=$seasonId")
        val response = playerStatisticsQueryComposer.getSoloRankedBrawlerStatistics(BrawlStarsTag(tag), season)
        return ResponseEntity.ok(response)
    }

    @GetMapping("/v1/statistics/players/{tag}/brawler-role/ranked")
    fun getRankedBrawlerRoleStatistics(
        @PathVariable tag: String,
        @RequestParam(required = false) seasonNumber: Int?,
    ): ResponseEntity<PlayerBrawlerRoleStatisticsResponse> {
        val season =
            BrawlPassSeason.resolve(seasonNumber, clock)
                ?: throw CoreException(ErrorType.INVALID_REQUEST, "seasonNumber=$seasonNumber")
        val response = playerStatisticsQueryComposer.getRankedBrawlerRoleStatistics(BrawlStarsTag(tag), season)
        return ResponseEntity.ok(response)
    }

    @GetMapping("/v1/statistics/players/{tag}/brawler-role/solo-ranked")
    fun getSoloRankedBrawlerRoleStatistics(
        @PathVariable tag: String,
        @RequestParam(required = false) seasonId: Int?,
    ): ResponseEntity<PlayerBrawlerRoleStatisticsResponse> {
        val season =
            RankedSeason.resolve(seasonId, clock)
                ?: throw CoreException(ErrorType.INVALID_REQUEST, "seasonId=$seasonId")
        val response = playerStatisticsQueryComposer.getSoloRankedBrawlerRoleStatistics(BrawlStarsTag(tag), season)
        return ResponseEntity.ok(response)
    }
}
