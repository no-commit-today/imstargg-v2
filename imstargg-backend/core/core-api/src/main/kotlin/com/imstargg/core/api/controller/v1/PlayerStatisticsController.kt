package com.imstargg.core.api.controller.v1

import com.imstargg.core.api.controller.v1.response.PlayerBrawlerRoleStatisticsResponse
import com.imstargg.core.api.controller.v1.response.PlayerBrawlerStatisticsResponse
import com.imstargg.core.api.query.PlayerStatisticsQueryComposer
import com.imstargg.core.domain.brawlstars.BrawlStarsTag
import com.imstargg.core.enums.BrawlPassSeason
import com.imstargg.core.enums.RankedSeason
import com.imstargg.core.error.CoreException
import com.imstargg.core.error.ErrorType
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
        val season = seasonNumber?.let { BrawlPassSeason.ofNumber(it) } ?: BrawlPassSeason.current(clock)
        val response = playerStatisticsQueryComposer.getRankedBrawlerStatistics(BrawlStarsTag(tag), season)
        return ResponseEntity.ok(response)
    }

    @GetMapping("/v1/statistics/players/{tag}/brawler/solo-ranked")
    fun getSoloRankedBrawlerStatistics(
        @PathVariable tag: String,
        @RequestParam(required = false) seasonId: Int?,
    ): ResponseEntity<PlayerBrawlerStatisticsResponse> {
        val season = resolveRankedSeason(seasonId)
        val response = playerStatisticsQueryComposer.getSoloRankedBrawlerStatistics(BrawlStarsTag(tag), season)
        return ResponseEntity.ok(response)
    }

    @GetMapping("/v1/statistics/players/{tag}/brawler-role/ranked")
    fun getRankedBrawlerRoleStatistics(
        @PathVariable tag: String,
        @RequestParam(required = false) seasonNumber: Int?,
    ): ResponseEntity<PlayerBrawlerRoleStatisticsResponse> {
        val season = seasonNumber?.let { BrawlPassSeason.ofNumber(it) } ?: BrawlPassSeason.current(clock)
        val response = playerStatisticsQueryComposer.getRankedBrawlerRoleStatistics(BrawlStarsTag(tag), season)
        return ResponseEntity.ok(response)
    }

    @GetMapping("/v1/statistics/players/{tag}/brawler-role/solo-ranked")
    fun getSoloRankedBrawlerRoleStatistics(
        @PathVariable tag: String,
        @RequestParam(required = false) seasonId: Int?,
    ): ResponseEntity<PlayerBrawlerRoleStatisticsResponse> {
        val season = resolveRankedSeason(seasonId)
        val response = playerStatisticsQueryComposer.getSoloRankedBrawlerRoleStatistics(BrawlStarsTag(tag), season)
        return ResponseEntity.ok(response)
    }

    /**
     * [RankedSeason.V2.ofId] 는 범위 밖 id 에 [IllegalArgumentException](500) 을 던지므로,
     * 첫 시즌~현재 시즌으로 닫힌 [RankedSeason.V2.all] 에서 찾아 모두 400 으로 거부한다.
     */
    private fun resolveRankedSeason(seasonId: Int?): RankedSeason.V2 {
        if (seasonId == null) {
            return RankedSeason.V2.current(clock)
        }
        return RankedSeason.V2.all(clock).find { it.id == seasonId }
            ?: throw CoreException(ErrorType.INVALID_REQUEST, "seasonId=$seasonId")
    }
}
