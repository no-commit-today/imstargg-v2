package com.imstargg.api.statistics.controller

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.controller.query.StatsQueryComposer
import com.imstargg.api.statistics.controller.response.BrawlerEnemyResultStatsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerEventResultStatsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerItemOwnershipStatsResponse
import com.imstargg.api.statistics.controller.response.BrawlerPairResultStatsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerRankStatsResponse
import com.imstargg.api.statistics.controller.response.BrawlerResultStatsResponse
import com.imstargg.api.statistics.controller.response.BrawlerTrioResultStatsItemResponse
import com.imstargg.api.statistics.controller.response.StatsPatchResponse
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
class StatsController(
    private val statsQueryComposer: StatsQueryComposer,
) {
    @GetMapping("/v1/statistics/patches")
    fun getPatches(): ResponseEntity<ListResponse<StatsPatchResponse>> = ResponseEntity.ok(statsQueryComposer.getPatches())

    @GetMapping("/v1/statistics/brawler/result")
    fun getBrawlerResultStats(
        @RequestParam eventId: Long?,
        @RequestParam tierRange: StatsTierRange,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) patchDate: LocalDate,
    ): ResponseEntity<BrawlerResultStatsResponse> {
        val response =
            statsQueryComposer.getBrawlerResultStats(
                eventId = eventId?.let { BrawlStarsId(it) },
                tierRange = tierRange,
                patchDate = patchDate,
            )
        return ResponseEntity.ok(response)
    }

    @GetMapping("/v1/statistics/brawler/event/result")
    fun getBrawlerEventResultStats(
        @RequestParam brawlerId: Long,
        @RequestParam tierRange: StatsTierRange,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) patchDate: LocalDate,
    ): ResponseEntity<ListResponse<BrawlerEventResultStatsItemResponse>> {
        val responses =
            statsQueryComposer.getBrawlerEventResultStats(
                brawlerId = BrawlStarsId(brawlerId),
                tierRange = tierRange,
                patchDate = patchDate,
            )
        return ResponseEntity.ok(ListResponse(responses))
    }

    @GetMapping("/v1/statistics/brawler/pair/result")
    fun getBrawlerPairResultStats(
        @RequestParam brawlerId: Long,
        @RequestParam tierRange: StatsTierRange,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) patchDate: LocalDate,
    ): ResponseEntity<ListResponse<BrawlerPairResultStatsItemResponse>> {
        val responses =
            statsQueryComposer.getBrawlerPairResultStats(
                brawlerId = BrawlStarsId(brawlerId),
                tierRange = tierRange,
                patchDate = patchDate,
            )
        return ResponseEntity.ok(ListResponse(responses))
    }

    @GetMapping("/v1/statistics/brawler/trio/result")
    fun getBrawlerTrioResultStats(
        @RequestParam brawlerId: Long,
        @RequestParam tierRange: StatsTierRange,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) patchDate: LocalDate,
    ): ResponseEntity<ListResponse<BrawlerTrioResultStatsItemResponse>> {
        val responses =
            statsQueryComposer.getBrawlerTrioResultStats(
                brawlerId = BrawlStarsId(brawlerId),
                tierRange = tierRange,
                patchDate = patchDate,
            )
        return ResponseEntity.ok(ListResponse(responses))
    }

    @GetMapping("/v1/statistics/brawler/enemy/result")
    fun getEnemyResultStats(
        @RequestParam brawlerId: Long,
        @RequestParam tierRange: StatsTierRange,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) patchDate: LocalDate,
    ): ResponseEntity<ListResponse<BrawlerEnemyResultStatsItemResponse>> {
        val responses =
            statsQueryComposer.getEnemyResultStats(
                brawlerId = BrawlStarsId(brawlerId),
                tierRange = tierRange,
                patchDate = patchDate,
            )
        return ResponseEntity.ok(ListResponse(responses))
    }

    @GetMapping("/v1/statistics/brawler/rank")
    fun getBrawlerRankStats(
        @RequestParam eventId: Long,
        @RequestParam tierRange: StatsTierRange,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) patchDate: LocalDate,
    ): ResponseEntity<ListResponse<BrawlerRankStatsResponse>> {
        val responses =
            statsQueryComposer.getBrawlerRankStats(
                eventId = BrawlStarsId(eventId),
                tierRange = tierRange,
                patchDate = patchDate,
            )
        return ResponseEntity.ok(ListResponse(responses))
    }

    @GetMapping("/v1/statistics/brawler/item/ownership")
    fun getBrawlerItemOwnershipStats(
        @RequestParam brawlerId: Long,
        @RequestParam trophyRange: BrawlerTrophyRange,
    ): ResponseEntity<BrawlerItemOwnershipStatsResponse> {
        val response =
            statsQueryComposer.getBrawlerItemOwnershipStats(
                brawlerId = BrawlStarsId(brawlerId),
                trophyRange = trophyRange,
            )
        return ResponseEntity.ok(response)
    }
}
