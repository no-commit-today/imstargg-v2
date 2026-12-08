package com.imstargg.api.statistics.controller

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.controller.query.StatisticsQueryComposer
import com.imstargg.api.statistics.controller.response.BrawlerEnemyResultStatisticsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerItemOwnershipStatisticsResponse
import com.imstargg.api.statistics.controller.response.BrawlerPairResultStatisticsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerRankStatisticsResponse
import com.imstargg.api.statistics.controller.response.BrawlerResultStatisticsResponse
import com.imstargg.api.statistics.controller.response.BrawlerTrioResultStatisticsItemResponse
import com.imstargg.api.statistics.controller.response.StatisticsPatchResponse
import com.imstargg.api.support.ListResponse
import com.imstargg.core.enums.BrawlerTrophyRange
import com.imstargg.core.enums.StatsTierRange
import org.springframework.format.annotation.DateTimeFormat
import org.springframework.http.ResponseEntity
import org.springframework.validation.annotation.Validated
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.time.LocalDate

@RestController
@Validated
class StatisticsController(
    private val statisticsQueryComposer: StatisticsQueryComposer,
) {
    @GetMapping("/v1/statistics/patches")
    fun getPatches(): ResponseEntity<ListResponse<StatisticsPatchResponse>> = ResponseEntity.ok(statisticsQueryComposer.getPatches())

    @GetMapping("/v1/statistics/brawler/result")
    fun getBrawlerResultStatistics(
        @RequestParam eventId: Long?,
        @RequestParam tierRange: StatsTierRange,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) patchDate: LocalDate,
    ): ResponseEntity<BrawlerResultStatisticsResponse> {
        val response =
            statisticsQueryComposer.getBrawlerResultStatistics(
                eventId = eventId?.let { BrawlStarsId(it) },
                tierRange = tierRange,
                patchDate = patchDate,
            )
        return ResponseEntity.ok(response)
    }

    @GetMapping("/v1/statistics/brawler/pair/result")
    fun getBrawlerPairResultStatistics(
        @RequestParam brawlerId: Long,
        @RequestParam tierRange: StatsTierRange,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) patchDate: LocalDate,
    ): ResponseEntity<ListResponse<BrawlerPairResultStatisticsItemResponse>> {
        val responses =
            statisticsQueryComposer.getBrawlerPairResultStatistics(
                brawlerId = BrawlStarsId(brawlerId),
                tierRange = tierRange,
                patchDate = patchDate,
            )
        return ResponseEntity.ok(ListResponse(responses))
    }

    @GetMapping("/v1/statistics/brawler/trio/result")
    fun getBrawlerTrioResultStatistics(
        @RequestParam brawlerId: Long,
        @RequestParam tierRange: StatsTierRange,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) patchDate: LocalDate,
    ): ResponseEntity<ListResponse<BrawlerTrioResultStatisticsItemResponse>> {
        val responses =
            statisticsQueryComposer.getBrawlerTrioResultStatistics(
                brawlerId = BrawlStarsId(brawlerId),
                tierRange = tierRange,
                patchDate = patchDate,
            )
        return ResponseEntity.ok(ListResponse(responses))
    }

    @GetMapping("/v1/statistics/brawler/enemy/result")
    fun getEnemyResultStatistics(
        @RequestParam brawlerId: Long,
        @RequestParam tierRange: StatsTierRange,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) patchDate: LocalDate,
    ): ResponseEntity<ListResponse<BrawlerEnemyResultStatisticsItemResponse>> {
        val responses =
            statisticsQueryComposer.getEnemyResultStatistics(
                brawlerId = BrawlStarsId(brawlerId),
                tierRange = tierRange,
                patchDate = patchDate,
            )
        return ResponseEntity.ok(ListResponse(responses))
    }

    @GetMapping("/v1/statistics/brawler/rank")
    fun getBrawlerRankStatistics(
        @RequestParam eventId: Long,
        @RequestParam tierRange: StatsTierRange,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) patchDate: LocalDate,
    ): ResponseEntity<ListResponse<BrawlerRankStatisticsResponse>> {
        val responses =
            statisticsQueryComposer.getBrawlerRankStatistics(
                eventId = BrawlStarsId(eventId),
                tierRange = tierRange,
                patchDate = patchDate,
            )
        return ResponseEntity.ok(ListResponse(responses))
    }

    @GetMapping("/v1/statistics/brawler/item/ownership")
    fun getBrawlerItemOwnershipStatistics(
        @RequestParam brawlerId: Long,
        @RequestParam trophyRange: BrawlerTrophyRange,
    ): ResponseEntity<BrawlerItemOwnershipStatisticsResponse> {
        val response =
            statisticsQueryComposer.getBrawlerItemOwnershipStatistics(
                brawlerId = BrawlStarsId(brawlerId),
                trophyRange = trophyRange,
            )
        return ResponseEntity.ok(response)
    }
}
