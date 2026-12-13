package com.imstargg.batch.statistics.domain.percentile

import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounter.Companion.MAX_RANKED_WINDOW_HOURS
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileCounter.Companion.MAX_TROPHY_WINDOW_DAYS
import java.util.TreeMap

/**
 * [PlayerPercentileCounter] 가 센 수. 슬롯을 창만큼 합쳐 지표의 분포를 낸다.
 *
 * 창 안에 센 계정이 없는 브롤러 · 시즌은 맵에 없다.
 *
 * @property readCount 받은 줄 수. 창 밖의 줄도 든다.
 * @property notFoundCount 창 안의 없는 태그 줄 수.
 * @property emptyAccountCount 창 안의 빈 계정 줄 수. 없는 태그 줄은 들지 않는다.
 */
class PlayerPercentileCounts internal constructor(
    val readCount: Long,
    val notFoundCount: Long,
    val emptyAccountCount: Long,
    private val trophyCountsByDaySlot: Array<IntArray>,
    private val brawlerTrophyCountsByDaySlot: Map<Long, Array<IntArray>>,
    private val rankedEloCountsByHourSlot: Map<Int, Array<IntArray>>,
    private val rankedNonParticipantCountsByHourSlot: Map<Int, LongArray>,
) {
    fun trophyDistribution(windowDays: Int): PlayerPercentileDistribution {
        requireTrophyWindow(windowDays)
        return distributionOf(countsBySlot = trophyCountsByDaySlot, slotCount = windowDays)
    }

    /** 브롤러 ID → 그 브롤러를 가진 계정의 트로피 분포. 브롤러 ID 차례다. */
    fun brawlerTrophyDistributions(windowDays: Int): Map<Long, PlayerPercentileDistribution> {
        requireTrophyWindow(windowDays)
        val distributions = TreeMap<Long, PlayerPercentileDistribution>()
        brawlerTrophyCountsByDaySlot.forEach { (brawlerId, countsBySlot) ->
            val distribution = distributionOf(countsBySlot = countsBySlot, slotCount = windowDays)
            if (distribution.denominator > 0) distributions[brawlerId] = distribution
        }
        return distributions
    }

    /** 브롤러 ID → 그 브롤러를 가진 계정 수. [brawlerTrophyDistributions] 의 분모와 같다. 브롤러 ID 차례다. */
    fun brawlerDenominators(windowDays: Int): Map<Long, Long> {
        requireTrophyWindow(windowDays)
        val denominators = TreeMap<Long, Long>()
        brawlerTrophyCountsByDaySlot.forEach { (brawlerId, countsBySlot) ->
            val denominator = countOf(countsBySlot = countsBySlot, slotCount = windowDays)
            if (denominator > 0) denominators[brawlerId] = denominator
        }
        return denominators
    }

    /** 시즌 ID → 창 안의 줄 수(참가 · 미참가를 합친다. 빈 계정 제외). 시즌 ID 0 도 든다. 시즌 ID 차례다. */
    fun rankedSeasonCounts(withinHours: Int): Map<Int, Long> {
        requireRankedWindow(withinHours)
        val seasonCounts = TreeMap<Int, Long>()
        (rankedEloCountsByHourSlot.keys + rankedNonParticipantCountsByHourSlot.keys).forEach { rankedSeasonId ->
            val participantCount =
                rankedEloCountsByHourSlot[rankedSeasonId]?.let { countOf(countsBySlot = it, slotCount = withinHours) } ?: 0L
            val count = participantCount + rankedNonParticipantCount(rankedSeasonId = rankedSeasonId, windowHours = withinHours)
            if (count > 0) seasonCounts[rankedSeasonId] = count
        }
        return seasonCounts
    }

    /** 그 시즌에 참가한 계정의 점수 분포. */
    fun rankedDistribution(
        rankedSeasonId: Int,
        windowHours: Int,
    ): PlayerPercentileDistribution {
        requireRankedWindow(windowHours)
        val countsBySlot = rankedEloCountsByHourSlot[rankedSeasonId] ?: return PlayerPercentileDistribution(TreeMap())
        return distributionOf(countsBySlot = countsBySlot, slotCount = windowHours)
    }

    /** 그 시즌의 줄 가운데 참가하지 않은 계정 수. */
    fun rankedNonParticipantCount(
        rankedSeasonId: Int,
        windowHours: Int,
    ): Long {
        requireRankedWindow(windowHours)
        val countsBySlot = rankedNonParticipantCountsByHourSlot[rankedSeasonId] ?: return 0L
        return (0 until windowHours).sumOf { countsBySlot[it] }
    }

    /** 앞 [slotCount] 개 슬롯을 값마다 합친다. */
    private fun distributionOf(
        countsBySlot: Array<IntArray>,
        slotCount: Int,
    ): PlayerPercentileDistribution {
        val slots = countsBySlot.copyOfRange(0, slotCount)
        val valueCount = slots.maxOf { it.size }
        val countsByValue = TreeMap<Int, Long>()
        for (value in 0 until valueCount) {
            val count = slots.sumOf { counts -> if (value < counts.size) counts[value].toLong() else 0L }
            if (count > 0) countsByValue[value] = count
        }
        return PlayerPercentileDistribution(countsByValue)
    }

    /** 앞 [slotCount] 개 슬롯에 센 계정 수. */
    private fun countOf(
        countsBySlot: Array<IntArray>,
        slotCount: Int,
    ): Long = (0 until slotCount).sumOf { slot -> countsBySlot[slot].sumOf { it.toLong() } }

    private fun requireTrophyWindow(windowDays: Int) {
        require(windowDays in 1..MAX_TROPHY_WINDOW_DAYS) { "트로피 창은 1~${MAX_TROPHY_WINDOW_DAYS}일이어야 한다: $windowDays" }
    }

    private fun requireRankedWindow(windowHours: Int) {
        require(windowHours in 1..MAX_RANKED_WINDOW_HOURS) { "경쟁전 창은 1~${MAX_RANKED_WINDOW_HOURS}시간이어야 한다: $windowHours" }
    }
}
