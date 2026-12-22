package com.imstargg.batch.statistics.domain.percentile

import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounter.Companion.MAX_RANKED_WINDOW_HOURS
import com.imstargg.core.enums.PlayerPercentile
import java.time.Duration
import java.time.Instant

/**
 * 다시 세기가 센 수와 시즌 기록으로 세대의 초안을 낸다(`docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.4 · 3.6).
 *
 * 현재 시즌과 그 시즌의 경쟁전 창을 정하고, 지표마다 창의 분포를 고른다. 분포는 층의 가중치로 센 것이고, 시즌과 창은 그대로 센 수로
 * 정한다(`docs/superpowers/specs/2026-12-22-player-percentile-registration-weight-design.md` 4.2).
 */
object PlayerPercentileGenerationPlanner {
    /** 현재 시즌을 고르는 범위(시간). 경쟁전 창의 상한과 따로다. */
    private const val CURRENT_SEASON_WITHIN_HOURS = 24
    private const val HOURS_PER_DAY = 24

    /** 경쟁전 기록이 없거나 새 시즌 값이 아직 매겨지지 않은 계정의 시즌 ID(3.4). 현재 시즌이 될 수 없다. */
    private const val NO_RANKED_SEASON_ID = 0

    /**
     * @param firstSeenAtBySeasonId 시즌 기록. 시즌 ID → 처음 보인 때. 값이 null 이면 처음 보인 때를 모르는 시즌이다.
     * @param rankedWindowDivisor 경쟁전 창은 시즌 나이(시간)를 이 수로 나눠 올림한 것에서 시작한다.
     * @param rankedWindowCapHours 경쟁전 창의 상한(시간).
     * @param rankedWeightsOf 경쟁전 창의 길이(시간) → 그 창의 가중치. 창이 정해진 뒤 한 번 부르고, 현재 시즌이 없으면 부르지 않는다.
     */
    fun plan(
        referenceAt: Instant,
        counts: PlayerPercentileCounts,
        firstSeenAtBySeasonId: Map<Int, Instant?>,
        rankedWindowDivisor: Int,
        rankedWindowCapHours: Int,
        rankedWeightsOf: (windowHours: Int) -> PlayerPercentileWeights,
    ): PlayerPercentileGenerationDraft {
        require(rankedWindowDivisor >= 1) { "경쟁전 창을 나누는 수는 1 이상이어야 한다: $rankedWindowDivisor" }
        require(rankedWindowCapHours in 1..MAX_RANKED_WINDOW_HOURS) {
            "경쟁전 창의 상한은 1~${MAX_RANKED_WINDOW_HOURS}시간이어야 한다: $rankedWindowCapHours"
        }
        val rankedWindow =
            rankedWindowOf(
                referenceAt = referenceAt,
                counts = counts,
                firstSeenAtBySeasonId = firstSeenAtBySeasonId,
                divisor = rankedWindowDivisor,
                capHours = rankedWindowCapHours,
            )
        val rankedWeights = rankedWindow?.let { rankedWeightsOf(it.windowHours) }
        return PlayerPercentileGenerationDraft(
            referenceAt = referenceAt,
            trophyWindowHours = counts.trophyWindowDays * HOURS_PER_DAY,
            trophyWeights = counts.trophyWeights,
            rankedWindow = rankedWindow,
            rankedWeights = rankedWeights,
            trophy = counts.weightedTrophyDistribution(),
            ranked =
                if (rankedWindow != null && rankedWeights != null) {
                    counts.weightedRankedDistribution(
                        rankedSeasonId = rankedWindow.rankedSeasonId,
                        windowHours = rankedWindow.windowHours,
                        weights = rankedWeights,
                    )
                } else {
                    null
                },
            brawlerTrophies = counts.weightedBrawlerTrophyDistributions(),
        )
    }

    private fun rankedWindowOf(
        referenceAt: Instant,
        counts: PlayerPercentileCounts,
        firstSeenAtBySeasonId: Map<Int, Instant?>,
        divisor: Int,
        capHours: Int,
    ): PlayerPercentileRankedWindow? {
        val rankedSeasonId =
            counts
                .rankedSeasonCounts(withinHours = CURRENT_SEASON_WITHIN_HOURS)
                .keys
                .filter { it != NO_RANKED_SEASON_ID }
                .maxOrNull() ?: return null
        // 기록에 모름(null)으로 적힌 시즌은 처음 본 것이 아니다. 값으로 가리면 그 시즌의 줄을 실행마다 다시 넣는다
        val firstSeen = !firstSeenAtBySeasonId.containsKey(rankedSeasonId)
        val firstSeenAt =
            when {
                !firstSeen -> firstSeenAtBySeasonId[rankedSeasonId]
                // 기록이 하나도 없던 첫 실행에서는 시즌이 이미 얼마나 지났는지 모른다
                firstSeenAtBySeasonId.isEmpty() -> null
                else -> referenceAt
            }
        // 겹친 실행에서는 다른 실행이 더 늦은 기준 시각으로 시즌을 먼저 적을 수 있다(3.5). 그때는 나이 0 으로 본다
        val seasonAgeHours = firstSeenAt?.let { ceilHours(Duration.between(it, referenceAt)).coerceAtLeast(0L) }
        // 시즌이 처음 보인 때(나이 0 이면 1시간)와 상한에서 멈춘다. 처음 보인 때를 모르면 상한까지다
        val maxWindowHours = seasonAgeHours?.coerceIn(1L, capHours.toLong())?.toInt() ?: capHours
        var windowHours = RankedPercentileWindow.hours(seasonAgeHours = seasonAgeHours, divisor = divisor, capHours = capHours)
        // 표본의 참가자가 하한에 못 미치면 한 시간씩 넓힌다. 멈춘 곳에서도 못 미치면 그대로 내고, 값을 내지 않는 것은 읽는 쪽이 정한다.
        // 가중한 수로 보면 표본이 적어도 하한을 넘으므로 그대로 센 분포로 본다
        while (windowHours < maxWindowHours) {
            val sampleCount = counts.rankedDistribution(rankedSeasonId = rankedSeasonId, windowHours = windowHours).sampleCount
            if (sampleCount >= PlayerPercentile.MIN_DENOMINATOR) break
            windowHours++
        }
        return PlayerPercentileRankedWindow(
            rankedSeasonId = rankedSeasonId,
            firstSeenAt = firstSeenAt,
            seasonAgeHours = seasonAgeHours,
            windowHours = windowHours,
            firstSeen = firstSeen,
        )
    }

    /** 시간 단위로 올린다. 2시간 30분이면 3시간이다. 처음 본 시각이 든 시간 칸을 창에 넣으려는 것이다(내리면 그 칸의 줄이 빠진다). */
    private fun ceilHours(duration: Duration): Long {
        val hours = duration.toHours()
        return if (duration > Duration.ofHours(hours)) hours + 1 else hours
    }
}
